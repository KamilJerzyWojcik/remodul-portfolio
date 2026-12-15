namespace Remodul.Orders.Infrastructure.Persistence;

public interface IOrdersGeneratedWorkDocumentationPdfRenderer
{
    Task<byte[]> Render(GeneratedWorkDocumentationPdfRenderRequest request, CancellationToken ct);
}

public sealed record GeneratedWorkDocumentationPdfRenderRequest(
    string Html,
    string DocumentTitle,
    string OrderNumber,
    string ContractorCompanyName,
    bool IsDraft,
    string SourceFingerprint,
    DateTimeOffset GeneratedAtUtc);
