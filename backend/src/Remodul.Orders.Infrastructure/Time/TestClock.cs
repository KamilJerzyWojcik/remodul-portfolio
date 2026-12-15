using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Time;

public sealed class TestClock(TimeProvider timeProvider) : WarsawOrdersClock(timeProvider), IOrdersClockOverride
{
    private readonly object _sync = new();
    private DateOnly? _todayOverride;

    public bool IsEnabled => true;

    public override DateOnly GetToday()
    {
        lock (_sync)
        {
            if (_todayOverride.HasValue)
                return _todayOverride.Value;

            return base.GetToday();
        }
    }

    public void SetToday(DateOnly? date)
    {
        lock (_sync)
        {
            _todayOverride = date;
        }
    }
}
