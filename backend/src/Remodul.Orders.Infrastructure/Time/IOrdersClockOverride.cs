namespace Remodul.Orders.Infrastructure.Time;

public interface IOrdersClockOverride
{
    bool IsEnabled { get; }
    void SetToday(DateOnly? date);
}
