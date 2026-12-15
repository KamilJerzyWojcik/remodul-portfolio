namespace Remodul.Api.UnitTests;

public sealed class ApiParsingRulesTests
{
    [Theory]
    [InlineData("07:00", 7, 0)]
    [InlineData("23:59", 23, 59)]
    public void Try_parse_time_accepts_expected_format(string value, int hour, int minute)
    {
        var success = ApiParsingRules.TryParseTime(value, out var parsed);

        Assert.True(success);
        Assert.Equal(new TimeOnly(hour, minute), parsed);
    }

    [Theory]
    [InlineData("")]
    [InlineData("7:00")]
    [InlineData("07-00")]
    [InlineData("24:00")]
    [InlineData("ab:cd")]
    public void Try_parse_time_rejects_invalid_values(string value)
    {
        var success = ApiParsingRules.TryParseTime(value, out _);

        Assert.False(success);
    }

    [Theory]
    [InlineData("2026-02-23", 2026, 2, 23)]
    [InlineData("2026-12-31", 2026, 12, 31)]
    public void Try_parse_date_accepts_expected_format(string value, int year, int month, int day)
    {
        var success = ApiParsingRules.TryParseDate(value, out var parsed);

        Assert.True(success);
        Assert.Equal(new DateOnly(year, month, day), parsed);
    }

    [Theory]
    [InlineData("")]
    [InlineData("2026/02/23")]
    [InlineData("23-02-2026")]
    [InlineData("2026-02-30")]
    [InlineData("bad-date")]
    public void Try_parse_date_rejects_invalid_values(string value)
    {
        var success = ApiParsingRules.TryParseDate(value, out _);

        Assert.False(success);
    }
}
