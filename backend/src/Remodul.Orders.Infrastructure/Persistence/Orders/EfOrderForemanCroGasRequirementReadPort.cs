using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderForemanCroGasRequirementReadPort(DbContext db)
    : IOrderForemanCroGasRequirementReadPort
{
    public Task<bool> IsCroGasRequired(Guid orderId, CancellationToken ct)
        => OrderForemanCroGasRequirementReader.IsCroGasRequired(db, orderId, ct);
}
