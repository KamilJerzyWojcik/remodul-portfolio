using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.UnitTests;

public sealed class ForemanHistoryMetadataReaderTests
{
    [Fact]
    public void From_payload_extracts_queryable_foreman_metadata()
    {
        const string payloadJson = """
            {
              "mutationId": " mutation-1 ",
              "mediaId": "media-1",
              "requestId": "request-1",
              "syncRefId": "sync-1",
              "objectId": "object-1"
            }
            """;

        var metadata = ForemanHistoryMetadataReader.FromPayload(payloadJson);

        Assert.Equal("mutation-1", metadata.MutationId);
        Assert.Equal("media-1", metadata.MediaId);
        Assert.Equal("request-1", metadata.RequestId);
        Assert.Equal("sync-1", metadata.SyncRefId);
        Assert.Equal("object-1", metadata.ObjectId);
    }

    [Fact]
    public void From_payload_uses_during_object_id_when_object_id_is_missing()
    {
        const string payloadJson = """{ "duringObjectId": "during-object-1" }""";

        var metadata = ForemanHistoryMetadataReader.FromPayload(payloadJson);

        Assert.Equal("during-object-1", metadata.ObjectId);
    }

    [Fact]
    public void From_payload_tolerates_invalid_shapes_and_caps_indexed_values()
    {
        var longMutationId = new string('x', 120);
        var payloadJson = $$"""{ "mutationId": "{{longMutationId}}", "mediaId": 7, "objectId": "   " }""";

        var metadata = ForemanHistoryMetadataReader.FromPayload(payloadJson);

        Assert.Equal(new string('x', 100), metadata.MutationId);
        Assert.Null(metadata.MediaId);
        Assert.Null(metadata.ObjectId);
        Assert.Equal(new ForemanHistoryMetadata(null, null, null, null, null), ForemanHistoryMetadataReader.FromPayload("{invalid"));
    }
}
