namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanDuringObjectWritePort
{
    Task<Guid?> ResolveWarehouseObjectId(Guid orderId, string objectId, CancellationToken ct);

    Task UpsertClientWarehouseObject(
        Guid orderId,
        Guid contractorAccountId,
        Guid warehouseObjectId,
        string visibleObjectId,
        string name,
        string createdByRole,
        DateTimeOffset occurredAt,
        CancellationToken ct);

    Task MarkClientWarehouseObjectAsRegular(
        Guid orderId,
        Guid contractorAccountId,
        Guid warehouseObjectId,
        CancellationToken ct);

    Task<bool> DeleteClientWarehouseObject(
        Guid orderId,
        Guid contractorAccountId,
        Guid warehouseObjectId,
        CancellationToken ct);

    Task<string?> ReadCreatedByRole(
        Guid orderId,
        Guid contractorAccountId,
        Guid warehouseObjectId,
        CancellationToken ct);
}

public interface IOrderForemanDuringTopologyReadPort
{
    Task<ForemanDuringTopologySnapshot> Read(Guid orderId, CancellationToken ct);
}

public interface IOrderForemanCroGasRequirementReadPort
{
    Task<bool> IsCroGasRequired(Guid orderId, CancellationToken ct);
}

public sealed record ForemanDuringTopologySnapshot(
    IReadOnlyList<ForemanDuringTopologyObject> Objects,
    IReadOnlyDictionary<(string ObjectId, string ShotKey), ForemanDuringTopologyShot> LatestShots)
{
    public static ForemanDuringTopologySnapshot Empty { get; } = new(
        [],
        new Dictionary<(string ObjectId, string ShotKey), ForemanDuringTopologyShot>());
}

public sealed record ForemanDuringTopologyObject(
    string ObjectId,
    string Name,
    DateTimeOffset CreatedAt,
    bool IsClientWarehouse,
    bool IsMissingOnStore,
    string? Tag,
    string? StatusLabel,
    Guid? WarehouseObjectId,
    ForemanDuringObjectCancellation? Cancellation = null,
    string? CreatedByRole = null)
{
    public ForemanDuringTopologyObject(
        string objectId,
        string name,
        DateTimeOffset createdAt,
        bool isClientWarehouse,
        string? tag,
        string? statusLabel,
        Guid? warehouseObjectId)
        : this(objectId, name, createdAt, isClientWarehouse, false, tag, statusLabel, warehouseObjectId, null, null)
    {
    }
}

public sealed record ForemanDuringObjectCancellation(
    string Reason,
    DateTimeOffset CancelledAt,
    string CancelledByRole);

public sealed record ForemanDuringTopologyShot(
    string ObjectId,
    string ShotKey,
    string? ClientPhotoId,
    string? MediaId,
    DateTimeOffset OccurredAt);
