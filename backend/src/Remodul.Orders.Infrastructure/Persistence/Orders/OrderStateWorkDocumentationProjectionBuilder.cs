using System.Text.Json.Nodes;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderStateWorkDocumentationProjectionBuilder(
    OrderWorkDocumentationDocumentStateReader workDocumentationDocumentStateReader,
    OrderWorkDocumentationSnapshotService workDocumentationSnapshotService)
{
    private readonly OrderWorkDocumentationDocumentStateReader _workDocumentationDocumentStateReader = workDocumentationDocumentStateReader;
    private readonly OrderWorkDocumentationSnapshotService _workDocumentationSnapshotService = workDocumentationSnapshotService;

    public async Task<OrderGeneratedWorkDocumentationPdfResponse?> BuildGeneratedWorkDocumentationPdf(Guid orderId, CancellationToken ct)
    {
        var metadata = await _workDocumentationDocumentStateReader.LoadLatestGeneratedWorkDocumentationPdf(orderId, ct);
        if (metadata is null)
            return null;

        var snapshot = await _workDocumentationSnapshotService.Build(orderId, ct);
        if (snapshot is null)
            return null;

        var isStale = !string.Equals(snapshot.Fingerprint, metadata.SourceFingerprint, StringComparison.Ordinal);
        return new OrderGeneratedWorkDocumentationPdfResponse(
            FileName: metadata.FileName,
            GeneratedAtUtc: metadata.GeneratedAtUtc,
            GeneratedByUserId: metadata.GeneratedByUserId,
            SourceFingerprint: metadata.SourceFingerprint,
            IsDraft: metadata.IsDraft,
            IsStale: isStale,
            Status: isStale ? "stale" : metadata.IsDraft ? "draft" : "current");
    }

    public async Task<OrderWorkDocumentationApprovalResponse?> BuildWorkDocumentationApproval(Guid orderId, CancellationToken ct)
    {
        var approval = await _workDocumentationDocumentStateReader.LoadLatestWorkDocumentationApproval(orderId, ct);
        if (approval is null)
            return null;

        var snapshot = await _workDocumentationSnapshotService.Build(orderId, ct);
        var isValid = snapshot is not null
            && string.Equals(approval.ApprovedSourceFingerprint, snapshot.Fingerprint, StringComparison.Ordinal);
        return new OrderWorkDocumentationApprovalResponse(
            State: isValid ? "approved" : "invalid",
            ApprovedAtUtc: approval.ApprovedAtUtc,
            ApprovedByUserId: approval.ApprovedByUserId,
            ApprovedSourceFingerprint: approval.ApprovedSourceFingerprint,
            IsValid: isValid);
    }

    public async Task<OrderSealedWorkDocumentationPdfResponse?> BuildSealedWorkDocumentationPdf(Guid orderId, CancellationToken ct)
    {
        var sealedPdf = await _workDocumentationDocumentStateReader.LoadLatestSealedWorkDocumentationPdf(orderId, ct);
        if (sealedPdf is null)
            return null;

        return new OrderSealedWorkDocumentationPdfResponse(
            FileName: sealedPdf.FileName,
            SealedAtUtc: sealedPdf.SealedAtUtc,
            SealedByUserId: sealedPdf.SealedByUserId,
            SourceFingerprint: sealedPdf.SourceFingerprint,
            Status: "sealed");
    }
}
