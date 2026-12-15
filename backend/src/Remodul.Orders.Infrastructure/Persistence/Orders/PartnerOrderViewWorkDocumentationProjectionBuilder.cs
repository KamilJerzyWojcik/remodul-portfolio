namespace Remodul.Orders.Infrastructure.Persistence;

internal static class PartnerOrderViewWorkDocumentationProjectionBuilder
{
    public static PartnerWorkDocumentationResponse BuildWorkDocumentation(Guid orderId, OrderStateResponse state)
    {
        var generatedPdf = state.StageData.Execution.GeneratedWorkDocumentationPdf ?? state.StageData.Invoice.GeneratedWorkDocumentationPdf;
        var approval = state.StageData.Execution.WorkDocumentationApproval ?? state.StageData.Invoice.WorkDocumentationApproval;
        if (generatedPdf is null)
        {
            return new PartnerWorkDocumentationResponse(
                IsAvailable: false,
                FileName: null,
                DownloadUrl: null,
                Fingerprint: null,
                Status: "pending",
                GeneratedAt: null,
                ApprovalStatus: "missing");
        }

        var workDocumentationApproved = !generatedPdf.IsDraft
            && !generatedPdf.IsStale
            && approval is { IsValid: true };
        var approvalStatus = workDocumentationApproved
            ? "approved"
            : generatedPdf.IsStale ? "stale" : "pending_approval";

        return new PartnerWorkDocumentationResponse(
            IsAvailable: true,
            FileName: generatedPdf.FileName,
            DownloadUrl: $"/api/orders-v2/orders/{orderId}/work-documentation/generated-pdf/download",
            Fingerprint: generatedPdf.SourceFingerprint,
            Status: "available",
            GeneratedAt: generatedPdf.GeneratedAtUtc,
            ApprovalStatus: approvalStatus);
    }
}
