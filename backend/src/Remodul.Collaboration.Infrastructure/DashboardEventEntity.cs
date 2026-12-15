using Remodul.Collaboration.Application.Dashboard;

namespace Remodul.Collaboration.Infrastructure;

public sealed class DashboardEventEntity
{
    public Guid Id { get; set; }
    public Guid AccountId { get; set; }
    public DateTimeOffset OccurredAt { get; set; }
    public DashboardEventType EventType { get; set; }
    public string PayloadJson { get; set; } = string.Empty;
}

