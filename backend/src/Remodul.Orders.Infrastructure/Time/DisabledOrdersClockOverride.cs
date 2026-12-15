namespace Remodul.Orders.Infrastructure.Time;

public sealed class DisabledOrdersClockOverride : IOrdersClockOverride
{
    public bool IsEnabled => false;

    public void SetToday(DateOnly? date)
    {
    }
}
