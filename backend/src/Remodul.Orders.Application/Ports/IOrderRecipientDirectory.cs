namespace Remodul.Orders.Application.Ports;

/// <summary>
/// Single source of truth for the order-recipient resolution rules that are byte-for-byte identical
/// between realtime audience (<c>EfOrderAudienceResolver</c>) and push audience
/// (<c>OrderActionPushNotifier</c>): Partner, Koordynator, and the "is this account the active
/// warehouseman of the tenant" predicate. Both consumers delegate here so a change to these rules
/// (e.g. a new activity filter) cannot drift between the two delivery channels.
/// </summary>
/// <remarks>
/// Deliberately scoped to the roles whose queries are identical. Roles that genuinely diverge stay in
/// their own resolver: realtime fans out to ALL assigned workers and subcontractors, while push targets
/// the SINGLE foreman and has no subcontractor channel. Methods take the ids the caller already holds
/// (so no order reload) and never expose Infrastructure entities to the Application layer.
/// </remarks>
public interface IOrderRecipientDirectory
{
    /// <summary>Returns the partner account id when it is an active Partner profile of the tenant, else empty.</summary>
    Task<IReadOnlyList<Guid>> ResolvePartnerAccountIds(Guid partnerId, Guid tenantAccountId, CancellationToken ct);

    /// <summary>Returns the distinct account ids of active Koordynator profiles of the contractor tenant.</summary>
    Task<IReadOnlyList<Guid>> ResolveCoordinatorAccountIds(Guid contractorAccountId, CancellationToken ct);

    /// <summary>True when the account is an active Magazynier profile of the tenant.</summary>
    Task<bool> IsActiveWarehouseman(Guid warehousemanId, Guid tenantAccountId, CancellationToken ct);
}
