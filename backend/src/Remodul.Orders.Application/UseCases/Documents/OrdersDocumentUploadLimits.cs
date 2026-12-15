namespace Remodul.Orders.Application.UseCases.Documents;

public static class OrdersDocumentUploadLimits
{
    public const int MaxFileBytes = 15 * 1024 * 1024;
    public const int MaxTechnicalAdditionalAttachments = 10;
}
