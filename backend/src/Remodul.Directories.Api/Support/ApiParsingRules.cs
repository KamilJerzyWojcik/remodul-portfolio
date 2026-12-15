using System.Globalization;

namespace Remodul.Directories.Api.Support;

internal static class ApiParsingRules
{
    internal static bool TryParseDate(string value, out DateOnly date)
        => DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out date);
}
