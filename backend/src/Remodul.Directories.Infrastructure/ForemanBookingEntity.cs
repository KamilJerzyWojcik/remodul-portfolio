namespace Remodul.Directories.Infrastructure;

public sealed class ForemanBookingEntity
{
    public Guid Id { get; set; }
    public Guid ForemanId { get; set; }
    public DateOnly Date { get; set; }
}

