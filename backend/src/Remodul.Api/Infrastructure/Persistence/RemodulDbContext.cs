using Microsoft.EntityFrameworkCore;
using Remodul.Api.Infrastructure.Persistence.Configurations;
using Remodul.Collaboration.Infrastructure.Persistence;
using Remodul.Directories.Infrastructure.Persistence;
using Remodul.Iam.Infrastructure.Persistence;
using Remodul.Notifications.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.Persistence.Orders.Configurations;

namespace Remodul.Api.Infrastructure.Persistence;

public sealed class RemodulDbContext(DbContextOptions<RemodulDbContext> options) : DbContext(options)
{
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyIamPersistenceModel();
        modelBuilder.ApplyCollaborationPersistenceModel();
        modelBuilder.ApplyDirectoriesPersistenceModel();
        modelBuilder.ApplyOrdersPersistenceModel();
        modelBuilder.ApplyNotificationsPersistenceModel();
        modelBuilder.ApplyRemodulCrossModuleRelationships();
    }
}
