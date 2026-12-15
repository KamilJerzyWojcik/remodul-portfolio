using System.Text.Json;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanMediaCompletedPayloadBuilder
{
    public static string Build(
        string mediaId,
        string initPayload,
        string uploadPayload,
        ForemanMediaTags tags,
        string? mutationId,
        string? contextOverride = null)
        => JsonSerializer.Serialize(new
        {
            mediaId,
            context = contextOverride ?? ForemanMediaPayloadReader.ReadString(initPayload, "context"),
            objectId = ForemanMediaPayloadReader.ReadString(initPayload, "objectId"),
            shotKey = ForemanMediaPayloadReader.ReadString(initPayload, "shotKey"),
            clientMediaId = ForemanMediaPayloadReader.ReadString(initPayload, "clientMediaId"),
            tagKind = tags.TagKind,
            tagValue = tags.TagValue,
            additionalTags = tags.AdditionalTags,
            storedPath = ForemanMediaPayloadReader.ReadString(uploadPayload, "storedPath"),
            contentType = ForemanMediaPayloadReader.ReadString(uploadPayload, "contentType"),
            size = ForemanMediaPayloadReader.ReadLong(uploadPayload, "size"),
            createdAt = ForemanMediaPayloadReader.ReadString(initPayload, "createdAt"),
            mutationId,
        });
}
