using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.Documents.WorkDocumentationPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.WorkDocumentation;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersGenerateWorkDocumentationPdfCommandHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService,
    OrderWorkDocumentationDocumentStateReader workDocumentationDocumentStateReader,
    OrderCroGasCompletionStateReader croGasCompletionStateReader,
    OrderWorkDocumentationSnapshotService workDocumentationSnapshotService,
    OrdersWorkDocumentationPdfSourceBuilder sourceBuilder,
    WorkDocumentationPdfLayoutPlanner layoutPlanner,
    OrdersWorkDocumentationPdfHtmlRenderer htmlRenderer,
    IOrdersGeneratedWorkDocumentationPdfRenderer renderer)
{
    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrderWorkDocumentationDocumentStateReader _workDocumentationDocumentStateReader = workDocumentationDocumentStateReader;
    private readonly OrderCroGasCompletionStateReader _croGasCompletionStateReader = croGasCompletionStateReader;
    private readonly OrderWorkDocumentationSnapshotService _workDocumentationSnapshotService = workDocumentationSnapshotService;
    private readonly OrdersWorkDocumentationPdfSourceBuilder _sourceBuilder = sourceBuilder;
    private readonly WorkDocumentationPdfLayoutPlanner _layoutPlanner = layoutPlanner;
    private readonly OrdersWorkDocumentationPdfHtmlRenderer _htmlRenderer = htmlRenderer;
    private readonly IOrdersGeneratedWorkDocumentationPdfRenderer _renderer = renderer;

    public async Task<OrdersUseCaseResult> GenerateWorkDocumentationPdf(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var initialDecision = GenerateWorkDocumentationPdfUseCase.Validate(new WorkDocumentationGenerationInput(
            actor.Role,
            IsSealed: false,
            CroGasRequiresCoordinatorCompletion: false));
        var initialFailure = OrdersWorkDocumentationDecisionResults.ToFailure(
            initialDecision,
            actor,
            "orders",
            "generate-client-work-documentation-pdf");
        if (initialFailure is not null)
            return initialFailure;

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "generate-client-work-documentation-pdf");

        var sealState = await _workDocumentationDocumentStateReader.GetSealState(order.Id, ct);
        var croGasState = await _croGasCompletionStateReader.Read(order.Id, ct);
        var generationDecision = GenerateWorkDocumentationPdfUseCase.Validate(new WorkDocumentationGenerationInput(
            actor.Role,
            sealState.IsSealed,
            croGasState.RequiresCoordinatorCompletion));
        var generationFailure = OrdersWorkDocumentationDecisionResults.ToFailure(
            generationDecision,
            actor,
            "orders",
            "generate-client-work-documentation-pdf");
        if (generationFailure is not null)
            return generationFailure;

        var snapshot = await _workDocumentationSnapshotService.Build(order.Id, ct);
        if (snapshot is null)
            return NotFound("ORDER_NOT_FOUND");

        var generatedAtUtc = DateTimeOffset.UtcNow;
        var document = await _sourceBuilder.Build(order, snapshot.IsDraft, ct);
        var layout = _layoutPlanner.Plan(document);
        var html = _htmlRenderer.Render(layout);
        var pdfBytes = await _renderer.Render(
            new GeneratedWorkDocumentationPdfRenderRequest(
                html,
                "Dokumentacja prac partnera",
                order.OrderNumber,
                document.Metadata.ContractorCompanyName,
                snapshot.IsDraft,
                snapshot.Fingerprint,
                generatedAtUtc),
            ct);
        if (pdfBytes.Length == 0)
            return Conflict("ORDER_WORK_DOCUMENTATION_GENERATION_FAILED");

        var fallbackFileName = snapshot.IsDraft
            ? $"dokumentacja-prac-{order.OrderNumber}-roboczy.pdf"
            : $"dokumentacja-prac-{order.OrderNumber}.pdf";
        var displayFileName = OrdersV2FileStorageRules.SanitizePdfDisplayFileName(fallbackFileName, "generated-work-documentation.pdf");
        var safeFileName = OrdersV2FileStorageRules.BuildTimestampedPdfStorageFileName(displayFileName, "generated-work-documentation.pdf");
        var storedPath = _documentStorage.BuildStoredPath(
            order.Id,
            WorkDocumentationVocabulary.ToStorageFolder(WorkDocumentationStorageFolder.GeneratedPdf),
            safeFileName);

        var previousMetadata = await GetLatestGeneratedWorkDocumentationPdf(order.Id, ct);
        if (!string.IsNullOrWhiteSpace(previousMetadata?.StoredPath)
            && !string.Equals(previousMetadata.StoredPath, storedPath, StringComparison.OrdinalIgnoreCase)
            && await _documentStorage.Exists(previousMetadata.StoredPath, ct))
        {
            var deleted = await _documentStorage.TryDelete(previousMetadata.StoredPath, ct);
            if (!deleted)
                return Conflict("VALIDATION_WORK_DOCUMENTATION_REPLACE_FAILED");
        }

        await using (var stream = new MemoryStream(pdfBytes, writable: false))
        {
            await _documentStorage.Save(storedPath, stream, ct);
        }

        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = order.Id,
            OccurredAt = generatedAtUtc,
            EventType = WorkDocumentationVocabulary.ToWire(WorkDocumentationEventKind.GeneratedPdfUpdated),
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                fileName = displayFileName,
                storedPath,
                generatedAtUtc = generatedAtUtc.ToString("O"),
                generatedByUserId = actor.AccountId,
                sourceFingerprint = snapshot.Fingerprint,
                isDraft = snapshot.IsDraft,
            }),
        });

        order.UpdatedAt = generatedAtUtc;
        await _db.SaveChangesAsync(ct);

        var response = new GeneratedWorkDocumentationPdfResponse(
            FileName: displayFileName,
            GeneratedAtUtc: generatedAtUtc.ToString("O"),
            GeneratedByUserId: actor.AccountId,
            SourceFingerprint: snapshot.Fingerprint,
            IsDraft: snapshot.IsDraft,
            IsStale: false,
            Status: snapshot.IsDraft ? "draft" : "current");

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private Task<GeneratedWorkDocumentationPdfRecord?> GetLatestGeneratedWorkDocumentationPdf(Guid orderId, CancellationToken ct)
        => _workDocumentationDocumentStateReader.LoadLatestGeneratedWorkDocumentationPdf(orderId, ct);

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = resource },
                        new { field = "action", message = action },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));
}
