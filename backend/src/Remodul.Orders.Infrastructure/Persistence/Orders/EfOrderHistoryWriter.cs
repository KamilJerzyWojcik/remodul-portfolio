using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderHistoryWriter : IOrdersCoreHistoryRepository
{
    public Task<IReadOnlyList<string>> ListEventTypes(Guid orderId, CancellationToken ct)
        => Task.FromResult((IReadOnlyList<string>)[]);
}
