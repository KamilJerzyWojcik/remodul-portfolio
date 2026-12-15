namespace Remodul.Orders.Application.Ports;

/// <summary>
/// Resolves the set of account ids that should receive realtime notifications for an order (Z3).
/// The audience is computed once from the order aggregate and denormalized onto each realtime
/// event row, so the dispatcher fans out to per-account groups without re-reading the database.
/// </summary>
public interface IOrderAudienceResolver
{
    Task<IReadOnlyList<Guid>> ResolveAudienceAccountIds(Guid orderId, CancellationToken ct);
}
