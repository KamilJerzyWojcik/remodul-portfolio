using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.WorkDocumentation;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderWorkDocumentationDocumentStateReader(
    DbContext db,
    OrderWorkDocumentationSnapshotService workDocumentationSnapshotService)
{
    private readonly DbContext _db = db;
    private readonly OrderWorkDocumentationSnapshotService _workDocumentationSnapshotService = workDocumentationSnapshotService;

    internal async Task<GeneratedWorkDocumentationPdfRecord?> LoadLatestGeneratedWorkDocumentationPdf(Guid orderId, CancellationToken ct)
    {
        var payloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "GeneratedWorkDocumentationPdfUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        return payloads
            .Select(OrdersGeneratedWorkDocumentationPdfPayloads.Parse)
            .FirstOrDefault(x => x is not null);
    }

    internal async Task<WorkDocumentationApprovalRecord?> LoadLatestWorkDocumentationApproval(Guid orderId, CancellationToken ct)
    {
        var payloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "WorkDocumentationApproved")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        return payloads
            .Select(OrdersWorkDocumentationApprovalPayloads.Parse)
            .FirstOrDefault(x => x is not null);
    }

    internal async Task<SealedWorkDocumentationPdfRecord?> LoadLatestSealedWorkDocumentationPdf(Guid orderId, CancellationToken ct)
    {
        var payloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == OrdersHistoryEventTypeMapper.ToWire(OrdersHistoryEventType.WorkDocumentationSealed))
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        return payloads
            .Select(OrdersSealedWorkDocumentationPdfPayloads.Parse)
            .FirstOrDefault(x => x is not null);
    }

    internal async Task<OrderWorkDocumentationSealState> GetSealState(Guid orderId, CancellationToken ct)
    {
        var generatedPdf = await LoadLatestGeneratedWorkDocumentationPdf(orderId, ct);
        var approval = await LoadLatestWorkDocumentationApproval(orderId, ct);
        var sealedPdf = await LoadLatestSealedWorkDocumentationPdf(orderId, ct);
        var snapshot = await _workDocumentationSnapshotService.Build(orderId, ct);
        var currentFingerprint = snapshot?.Fingerprint;

        var generatedPdfIsCurrent = generatedPdf is not null
            && snapshot is not null
            && !generatedPdf.IsDraft
            && string.Equals(generatedPdf.SourceFingerprint, snapshot.Fingerprint, StringComparison.Ordinal);
        var approvalIsValid = approval is not null
            && snapshot is not null
            && string.Equals(approval.ApprovedSourceFingerprint, snapshot.Fingerprint, StringComparison.Ordinal);

        return new OrderWorkDocumentationSealState(
            GeneratedPdf: generatedPdf,
            Approval: approval,
            SealedPdf: sealedPdf,
            CurrentFingerprint: currentFingerprint,
            GeneratedPdfIsCurrent: generatedPdfIsCurrent,
            ApprovalIsValid: approvalIsValid);
    }
}

internal sealed record OrderWorkDocumentationSealState(
    GeneratedWorkDocumentationPdfRecord? GeneratedPdf,
    WorkDocumentationApprovalRecord? Approval,
    SealedWorkDocumentationPdfRecord? SealedPdf,
    string? CurrentFingerprint,
    bool GeneratedPdfIsCurrent,
    bool ApprovalIsValid)
{
    public bool IsReadyForSealing => GeneratedPdfIsCurrent && ApprovalIsValid && SealedPdf is null;
    public bool IsSealed => SealedPdf is not null;

    internal WorkDocumentationApprovalInput ToApprovalInput(OrdersRole role, bool croGasRequiresCoordinatorCompletion)
        => new(
            role,
            IsSealed,
            GeneratedPdf is not null,
            GeneratedPdfIsCurrent,
            GeneratedPdf?.IsDraft ?? false,
            croGasRequiresCoordinatorCompletion);

}
