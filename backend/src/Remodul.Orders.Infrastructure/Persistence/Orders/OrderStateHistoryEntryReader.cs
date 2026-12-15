using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderStateHistoryEntryReader(DbContext db)
{
    private readonly DbContext _db = db;

    public async Task<OrderV2HistoryEntryEntity?> GetLatest(Guid orderId, string eventType, CancellationToken ct)
        => await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);
}
