using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

// Coordinator generates the modernization protocol PDF. The handler keeps
// generation behind role/scope, no-approved-protocol, foreman K3, and
// current approved work-documentation gates.
public sealed class OrdersGenerateModernizationProtocolPdfCommandHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService,
    OrdersModernizationProtocolPdfSourceBuilder sourceBuilder,
    OrdersModernizationProtocolPdfHtmlRenderer htmlRenderer,
    IOrdersGeneratedModernizationProtocolPdfRenderer renderer,
    IOrderForemanActionNotificationPort notificationPort,
    IOrderForemanHistoryStore foremanHistoryStore,
    ModernizationProtocolStateReader modernizationProtocolStateReader,
    OrderWorkDocumentationDocumentStateReader workDocumentationDocumentStateReader)
{
    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrdersModernizationProtocolPdfSourceBuilder _sourceBuilder = sourceBuilder;
    private readonly OrdersModernizationProtocolPdfHtmlRenderer _htmlRenderer = htmlRenderer;
    private readonly IOrdersGeneratedModernizationProtocolPdfRenderer _renderer = renderer;
    private readonly IOrderForemanActionNotificationPort _notificationPort = notificationPort;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;
    private readonly ModernizationProtocolStateReader _modernizationProtocolStateReader = modernizationProtocolStateReader;
    private readonly OrderWorkDocumentationDocumentStateReader _workDocumentationDocumentStateReader = workDocumentationDocumentStateReader;

    public async Task<OrdersUseCaseResult> GenerateModernizationProtocolPdf(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders", "generate-modernization-protocol-pdf");

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "generate-modernization-protocol-pdf");

        var protocolState = await _modernizationProtocolStateReader.Read(order.Id, ct);
        var workDocumentationState = await _workDocumentationDocumentStateReader.GetSealState(order.Id, ct);
        var foremanAfterApproved = await IsForemanAfterApproved(order.Id, ct);
        var decision = GenerateModernizationProtocolPdfUseCase.Validate(
            new ModernizationProtocolPdfGenerationInput(
                actor.Role,
                foremanAfterApproved,
                workDocumentationState.GeneratedPdfIsCurrent && workDocumentationState.ApprovalIsValid,
                protocolState.IsApproved));

        if (decision == ModernizationProtocolPdfDecision.PermissionDenied)
            return PermissionDenied(actor, "orders", "generate-modernization-protocol-pdf");

        if (decision == ModernizationProtocolPdfDecision.ForemanAfterNotApproved)
            return Conflict("FOREMAN_AFTER_NOT_APPROVED");

        if (decision == ModernizationProtocolPdfDecision.WorkDocumentationNotReady)
            return Conflict("WORK_DOCUMENTATION_NOT_READY_FOR_MODERNIZATION_PROTOCOL");

        if (decision == ModernizationProtocolPdfDecision.AlreadyApproved)
            return Conflict("MODERNIZATION_PROTOCOL_ALREADY_APPROVED");

        var generatedAtUtc = DateTimeOffset.UtcNow;
        var document = await _sourceBuilder.Build(order, generatedAtUtc, ct);
        var html = _htmlRenderer.Render(document);
        var pdfBytes = await _renderer.Render(
            new GeneratedModernizationProtocolPdfRenderRequest(
                html,
                "Protokol Example demontaz",
                order.OrderNumber,
                document.Metadata.ContractorCompanyName,
                generatedAtUtc),
            ct);

        if (pdfBytes.Length == 0)
            return Conflict("ORDER_MODERNIZATION_PROTOCOL_GENERATION_FAILED");

        var fallbackFileName = $"protokol-example-demontaz-{order.OrderNumber}.pdf";
        var displayFileName = OrdersV2FileStorageRules.SanitizePdfDisplayFileName(fallbackFileName, "modernization-protocol.pdf");
        var safeFileName = OrdersV2FileStorageRules.BuildTimestampedPdfStorageFileName(displayFileName, "modernization-protocol.pdf");
        var storedPath = _documentStorage.BuildStoredPath(order.Id, ModernizationProtocolVocabulary.StorageFolderGenerated, safeFileName);

        await using (var stream = new MemoryStream(pdfBytes, writable: false))
        {
            await _documentStorage.Save(storedPath, stream, ct);
        }

        var historyEntryId = Guid.NewGuid();
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = historyEntryId,
            OrderId = order.Id,
            OccurredAt = generatedAtUtc,
            EventType = ModernizationProtocolVocabulary.HistoryEventType,
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = JsonSerializer.Serialize(new
            {
                generated = new
                {
                    fileName = displayFileName,
                    storedPath,
                    generatedAtUtc = generatedAtUtc.ToString("O"),
                    generatedByAccountId = actor.AccountId,
                },
                signedSubmission = (object?)null,
            }),
        });

        order.UpdatedAt = generatedAtUtc;
        await _db.SaveChangesAsync(ct);

        await _notificationPort.NotifyPartnerProtocolToSign(order.Id, historyEntryId, ct);

        var response = new GenerateModernizationProtocolPdfResponse(
            FileName: displayFileName,
            StoredPath: storedPath,
            GeneratedAtUtc: generatedAtUtc.ToString("O"),
            GeneratedByUserId: actor.AccountId);

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private async Task<bool> IsForemanAfterApproved(Guid orderId, CancellationToken ct)
    {
        var entry = await _foremanHistoryStore.FindLatestEventPayload(
            orderId,
            [ForemanHistoryEventKind.AfterPartnerDecided],
            ct);

        if (entry?.PayloadJson is null)
            return false;

        var payload = OrdersV2PayloadRules.ParsePayload(entry.PayloadJson);
        var decisionWire = OrdersV2PayloadRules.ReadPayloadString(payload, "decision");
        return OrderForemanWorkflowWireMapper.TryParseDecision(decisionWire, out var decision)
            && decision == ForemanDecision.Approved;
    }

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult PermissionDenied(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = Array.Empty<object>(),
                    actor = new { actor.AccountId, role = actor.RoleWire },
                    resource,
                    action,
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = Array.Empty<object>(),
                    actor = new { actor.AccountId, role = actor.RoleWire },
                    resource,
                    action,
                },
                statusCode: StatusCodes.Status403Forbidden));
}

public sealed record GenerateModernizationProtocolPdfResponse(
    string FileName,
    string StoredPath,
    string GeneratedAtUtc,
    Guid GeneratedByUserId);
