using System.Text.Json.Nodes;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.UnitTests;

public sealed class ForemanWorkflowPayloadJsonTests
{
    [Fact]
    public void Read_json_string_trims_strings_and_ignores_missing_or_non_string_values()
    {
        var payload = new JsonObject
        {
            ["value"] = "  media-1  ",
            ["empty"] = "   ",
            ["number"] = 7,
        };

        Assert.Equal("media-1", ForemanWorkflowPayloadJson.ReadJsonString(payload, "value"));
        Assert.Null(ForemanWorkflowPayloadJson.ReadJsonString(payload, "empty"));
        Assert.Null(ForemanWorkflowPayloadJson.ReadJsonString(payload, "number"));
        Assert.Null(ForemanWorkflowPayloadJson.ReadJsonString(payload, "missing"));
    }

    [Fact]
    public void Try_read_payload_values_tolerates_invalid_json_and_number_or_string_shapes()
    {
        const string payloadJson = """
            {
              "mediaId": "media-123",
              "serverVersion": 42,
              "serverVersionText": "43",
              "completedAt": "2026-03-24T10:01:00.000Z"
            }
            """;

        Assert.Equal("media-123", ForemanWorkflowPayloadJson.TryReadPayloadString(payloadJson, "mediaId"));
        Assert.Equal(42, ForemanWorkflowPayloadJson.TryReadPayloadLong(payloadJson, "serverVersion"));
        Assert.Equal(43, ForemanWorkflowPayloadJson.TryReadPayloadLong(payloadJson, "serverVersionText"));
        Assert.Equal(
            DateTimeOffset.Parse("2026-03-24T10:01:00.000Z"),
            ForemanWorkflowPayloadJson.TryReadPayloadDateTimeOffset(payloadJson, "completedAt"));
        Assert.Null(ForemanWorkflowPayloadJson.TryReadPayloadString("{invalid", "mediaId"));
        Assert.Null(ForemanWorkflowPayloadJson.TryReadPayloadLong("{invalid", "serverVersion"));
    }

    [Fact]
    public void Try_read_payload_photo_tags_accepts_pascal_and_camel_case_and_skips_invalid_tags()
    {
        const string payloadJson = """
            {
              "additionalTags": [
                { "Kind": " preset ", "Value": " wejscie " },
                { "kind": "custom", "value": "agregat" },
                { "kind": "custom", "value": "" },
                { "kind": "", "value": "ignored" }
              ]
            }
            """;

        var tags = ForemanWorkflowPayloadJson.TryReadPayloadPhotoTags(payloadJson);

        Assert.Collection(
            tags,
            first =>
            {
                Assert.Equal("preset", first.Kind);
                Assert.Equal("wejscie", first.Value);
            },
            second =>
            {
                Assert.Equal("custom", second.Kind);
                Assert.Equal("agregat", second.Value);
            });
    }
}
