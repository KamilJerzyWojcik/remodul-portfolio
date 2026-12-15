using System.Globalization;

namespace Remodul.Collaboration.Api.Support;

internal static class ApiParsingRules
{
    internal static bool TryParseTime(string value, out TimeOnly time)
        => TimeOnly.TryParseExact(value, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out time);
}
