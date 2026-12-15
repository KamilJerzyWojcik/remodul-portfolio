namespace Remodul.Orders.Infrastructure.Persistence;

public interface IOrdersGeneratedModernizationProtocolPdfRenderer
{
    Task<byte[]> Render(GeneratedModernizationProtocolPdfRenderRequest request, CancellationToken ct);
}

public sealed record GeneratedModernizationProtocolPdfRenderRequest(
    string Html,
    string DocumentTitle,
    string OrderNumber,
    string ContractorCompanyName,
    DateTimeOffset GeneratedAtUtc);
