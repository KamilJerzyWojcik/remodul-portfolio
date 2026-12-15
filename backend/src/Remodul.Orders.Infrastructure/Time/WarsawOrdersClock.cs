using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Time;

public class WarsawOrdersClock(TimeProvider timeProvider) : IOrdersClock
{
    private static readonly TimeZoneInfo WarsawTimeZone = ResolveWarsawTimeZone();

    private readonly TimeProvider _timeProvider = timeProvider;

    public virtual DateOnly GetToday()
    {
        var warsawNow = TimeZoneInfo.ConvertTime(_timeProvider.GetUtcNow(), WarsawTimeZone);
        return DateOnly.FromDateTime(warsawNow.DateTime);
    }

    protected static TimeZoneInfo ResolveWarsawTimeZone()
    {
        foreach (var id in new[] { "Europe/Warsaw", "Central European Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        throw new InvalidOperationException("Warsaw time zone not found.");
    }
}
