using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersGetOrderDocumentsQueryHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService,
    OrderWorkDocumentationDocumentStateReader workDocumentationDocumentStateReader,
    ModernizationProtocolStateReader modernizationProtocolStateReader)
{
    private const string StatusAvailable = "available";
    private const string StatusPending = "pending";

    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrderWorkDocumentationDocumentStateReader _workDocumentationDocumentStateReader = workDocumentationDocumentStateReader;
    private readonly ModernizationProtocolStateReader _modernizationProtocolStateReader = modernizationProtocolStateReader;

    public async Task<OrdersUseCaseResult> GetOrderDocuments(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "read-order-documents");

        var orderCreatedEntry = await GetLatestHistoryEntry(order.Id, "OrderCreated", ct);
        var technicalEntry = await GetLatestHistoryEntry(order.Id, "TechnicalDataUpdated", ct);
        var orderCreatedPayload = OrdersV2PayloadRules.ParsePayload(orderCreatedEntry?.PayloadJson);
        var technicalPayload = OrdersV2PayloadRules.ParsePayload(technicalEntry?.PayloadJson);

        var items = new List<OrderDocumentItemResponse>
        {
            await BuildTechnicalItem(
                documentKey: "technical-old",
                title: "Stara technologia",
                technology: "old",
                technicalPayload,
                technicalEntry?.OccurredAt,
                ct),
            await BuildTechnicalItem(
                documentKey: "technical-new",
                title: "Nowa technologia",
                technology: "new",
                technicalPayload,
                technicalEntry?.OccurredAt,
                ct),
        };
        items.AddRange(await BuildAdditionalTechnicalItems(technicalPayload, technicalEntry?.OccurredAt, ct));

        items.Add(await BuildActiveWorkDocumentationItem(order.Id, ct));
        items.AddRange(await BuildModernizationProtocolItems(order, ct));

        var response = new OrderDocumentsResponse(
            OrderId: order.Id,
            OrderNumber: order.OrderNumber,
            Location: OrdersV2PayloadRules.ResolveOrderLocation(order.Location, orderCreatedPayload),
            ExecutionDate: order.ExecutionDate.ToString("yyyy-MM-dd"),
            Items: items);

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private async Task<IReadOnlyList<OrderDocumentItemResponse>> BuildAdditionalTechnicalItems(
        System.Text.Json.Nodes.JsonObject? technicalPayload,
        DateTimeOffset? updatedAt,
        CancellationToken ct)
    {
        var items = new List<OrderDocumentItemResponse>();
        foreach (var attachment in OrdersV2PayloadRules.ReadTechnicalAdditionalAttachments(technicalPayload))
        {
            if (!await HasExistingSafeFile(attachment.StoredPath, ct))
                continue;

            items.Add(new OrderDocumentItemResponse(
                DocumentKey: $"technical-additional-{attachment.AttachmentId:N}",
                Category: "specialist",
                Title: "Dodatkowy plik specjalisty",
                FileName: attachment.FileName,
                Status: StatusAvailable,
                CreatedAt: NormalizeIso(string.IsNullOrWhiteSpace(attachment.UploadedAtUtc) ? FormatUtc(updatedAt) : attachment.UploadedAtUtc),
                SourceRole: "Specjalista",
                DownloadKind: "technicalAdditionalAttachment",
                AttachmentId: attachment.AttachmentId));
        }

        return items;
    }

    private async Task<OrderDocumentItemResponse> BuildTechnicalItem(
        string documentKey,
        string title,
        string technology,
        System.Text.Json.Nodes.JsonObject? technicalPayload,
        DateTimeOffset? updatedAt,
        CancellationToken ct)
    {
        _ = OrdersV2FileStorageRules.TryResolveTechnicalPdfField(technology, out var fieldName, out _);
        var storedPath = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, fieldName);
        var available = await HasExistingSafeFile(storedPath, ct);
        var fileName = available
            ? OrdersV2FileStorageRules.ResolveTechnicalPdfFileName(technicalPayload, fieldName, storedPath)
            : null;

        return new OrderDocumentItemResponse(
            DocumentKey: documentKey,
            Category: "specialist",
            Title: title,
            FileName: fileName,
            Status: available ? StatusAvailable : StatusPending,
            CreatedAt: available ? FormatUtc(updatedAt) : null,
            SourceRole: "Specjalista",
            DownloadKind: "technicalPdf",
            Technology: technology);
    }

    private async Task<OrderDocumentItemResponse> BuildActiveWorkDocumentationItem(Guid orderId, CancellationToken ct)
    {
        var sealedMetadata = await _workDocumentationDocumentStateReader.LoadLatestSealedWorkDocumentationPdf(orderId, ct);
        if (sealedMetadata is not null)
            return await BuildSealedWorkDocumentationItem(sealedMetadata, ct);

        return await BuildGeneratedWorkDocumentationItem(orderId, ct);
    }

    private async Task<OrderDocumentItemResponse> BuildGeneratedWorkDocumentationItem(Guid orderId, CancellationToken ct)
    {
        var metadata = await _workDocumentationDocumentStateReader.LoadLatestGeneratedWorkDocumentationPdf(orderId, ct);
        var available = metadata is not null && await HasExistingSafeFile(metadata.StoredPath, ct);
        var title = metadata is { IsDraft: true }
            ? "PDF roboczy dokumentacji prac terenowego"
            : "PDF finalny dokumentacji prac terenowego";

        return new OrderDocumentItemResponse(
            DocumentKey: "work-documentation-generated",
            Category: "workDocumentation",
            Title: title,
            FileName: available ? metadata?.FileName : null,
            Status: available ? StatusAvailable : StatusPending,
            CreatedAt: available ? NormalizeIso(metadata?.GeneratedAtUtc) : null,
            SourceRole: "Koordynator",
            DownloadKind: "generatedWorkDocumentationPdf");
    }

    private async Task<OrderDocumentItemResponse> BuildSealedWorkDocumentationItem(SealedWorkDocumentationPdfRecord metadata, CancellationToken ct)
    {
        var available = await HasExistingSafeFile(metadata.StoredPath, ct);

        return new OrderDocumentItemResponse(
            DocumentKey: "work-documentation-sealed",
            Category: "workDocumentation",
            Title: "Finalny PDF dokumentacji prac",
            FileName: available ? metadata.FileName : null,
            Status: available ? StatusAvailable : StatusPending,
            CreatedAt: available ? NormalizeIso(metadata.SealedAtUtc) : null,
            SourceRole: "Koordynator",
            DownloadKind: "sealedWorkDocumentationPdf");
    }

    private async Task<IReadOnlyList<OrderDocumentItemResponse>> BuildModernizationProtocolItems(
        OrderV2OrderEntity order,
        CancellationToken ct)
    {
        var state = await _modernizationProtocolStateReader.Read(order.Id, ct);
        var items = new List<OrderDocumentItemResponse>();

        items.Add(await BuildGeneratedModernizationProtocolItem(state, ct));
        items.Add(await BuildSignedModernizationProtocolPackageItem(order, state, ct));

        return items;
    }

    private async Task<OrderDocumentItemResponse> BuildGeneratedModernizationProtocolItem(
        ModernizationProtocolStateSnapshot state,
        CancellationToken ct)
    {
        var available = !string.IsNullOrWhiteSpace(state.GeneratedStoredPath)
                        && await HasExistingSafeFile(state.GeneratedStoredPath, ct);

        return new OrderDocumentItemResponse(
            DocumentKey: "modernization-protocol-generated",
            Category: "modernizationProtocol",
            Title: "Protokol Example demontaz",
            FileName: available ? state.GeneratedFileName : null,
            Status: available ? StatusAvailable : StatusPending,
            CreatedAt: available ? NormalizeIso(state.GeneratedAtUtc) : null,
            SourceRole: "Koordynator",
            DownloadKind: "modernizationProtocolPdf");
    }

    private async Task<OrderDocumentItemResponse> BuildSignedModernizationProtocolPackageItem(
        OrderV2OrderEntity order,
        ModernizationProtocolStateSnapshot state,
        CancellationToken ct)
    {
        var available = state.HasSignedSubmission
                        && state.SignedAttachments.Count > 0
                        && await AllModernizationProtocolFilesExist(state.SignedAttachments, ct);

        return new OrderDocumentItemResponse(
            DocumentKey: "modernization-protocol-signed-package",
            Category: "modernizationProtocol",
            Title: "Podpisany pakiet protokolu partnera",
            FileName: available ? ResolveSignedModernizationProtocolFileName(order, state) : null,
            Status: available ? StatusAvailable : StatusPending,
            CreatedAt: available ? NormalizeIso(state.SignedSubmittedAtUtc) : null,
            SourceRole: "Partner",
            DownloadKind: "signedModernizationProtocolPackage");
    }

    private async Task<bool> AllModernizationProtocolFilesExist(
        IReadOnlyList<ModernizationProtocolSignedAttachmentSnapshot> attachments,
        CancellationToken ct)
    {
        foreach (var attachment in attachments)
        {
            if (!await HasExistingSafeFile(attachment.StoredPath, ct))
                return false;
        }

        return true;
    }

    private async Task<bool> HasExistingSafeFile(string? storedPath, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(storedPath))
            return false;

        try
        {
            if (!_documentStorage.IsPathWithinRoot(storedPath))
                return false;

            return await _documentStorage.Exists(storedPath, ct);
        }
        catch
        {
            return false;
        }
    }

    private async Task<OrderV2HistoryEntryEntity?> GetLatestHistoryEntry(Guid orderId, string eventType, CancellationToken ct)
        => await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);

    private static string ResolveSignedModernizationProtocolFileName(OrderV2OrderEntity order, ModernizationProtocolStateSnapshot state)
    {
        if (string.Equals(state.SignedPackageKind, ModernizationProtocolVocabulary.PackageKindPdf, StringComparison.Ordinal)
            && state.SignedAttachments.Count == 1)
            return state.SignedAttachments[0].FileName;

        return $"signed-modernization-protocol-{SanitizeArchiveName(order.OrderNumber, order.Id)}.zip";
    }

    private static string SanitizeArchiveName(string? orderNumber, Guid orderId)
    {
        var raw = string.IsNullOrWhiteSpace(orderNumber) ? orderId.ToString("N") : orderNumber.Trim();
        var sanitized = new string(raw.Select(ch => char.IsLetterOrDigit(ch) || ch is '-' or '_' ? ch : '-').ToArray()).Trim('-');
        return string.IsNullOrWhiteSpace(sanitized) ? orderId.ToString("N") : sanitized;
    }

    private static string? FormatUtc(DateTimeOffset? value)
        => value?.ToUniversalTime().ToString("O");

    private static string? NormalizeIso(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;

        return DateTimeOffset.TryParse(value, out var parsed)
            ? parsed.ToUniversalTime().ToString("O")
            : value;
    }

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
}
