namespace Remodul.Orders.Application.Ports;

public sealed record OrdersDocumentUpload(IReadOnlyList<OrdersDocumentUploadFile> Files)
{
    public static OrdersDocumentUpload Empty { get; } = new([]);
}

public sealed record OrdersDocumentUploadFile(
    string FileName,
    string? ContentType,
    long Length,
    Func<Stream> OpenReadStream);
