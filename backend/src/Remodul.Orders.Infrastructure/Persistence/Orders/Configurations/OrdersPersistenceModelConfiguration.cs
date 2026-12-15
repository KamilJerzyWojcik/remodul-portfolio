using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence.Orders.Configurations;

public static class OrdersPersistenceModelConfiguration
{
    public static ModelBuilder ApplyOrdersPersistenceModel(this ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(
            typeof(OrderV2OrderEntity).Assembly,
            type => type.Namespace == typeof(OrdersPersistenceModelConfiguration).Namespace);

        return modelBuilder;
    }
}
