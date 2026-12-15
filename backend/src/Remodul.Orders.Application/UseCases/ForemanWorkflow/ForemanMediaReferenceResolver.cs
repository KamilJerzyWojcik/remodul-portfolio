using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanMediaReferenceResolver
{
    public static ForemanCompletedMediaSnapshot? Resolve(
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeMedia,
        string context,
        string? objectId,
        string? shotKey,
        string? clientPhotoId,
        string? mediaId)
    {
        var normalizedContext = NormalizeLower(context);
        var normalizedObjectId = Normalize(objectId);
        var normalizedShotKey = NormalizeLower(shotKey);
        var normalizedClientPhotoId = Normalize(clientPhotoId);
        var normalizedMediaId = Normalize(mediaId);

        ForemanCompletedMediaSnapshot? byMediaId = null;
        if (!string.IsNullOrWhiteSpace(normalizedMediaId))
        {
            byMediaId = activeMedia.FirstOrDefault(
                item => string.Equals(item.MediaId, normalizedMediaId, StringComparison.Ordinal)
                        && string.Equals(item.Context, normalizedContext, StringComparison.OrdinalIgnoreCase)
                        && string.Equals(item.ObjectId, normalizedObjectId, StringComparison.Ordinal)
                        && string.Equals(item.ShotKey, normalizedShotKey, StringComparison.OrdinalIgnoreCase));
            if (byMediaId is null)
                return null;
        }

        ForemanCompletedMediaSnapshot? byClientMediaId = null;
        if (!string.IsNullOrWhiteSpace(normalizedClientPhotoId))
        {
            byClientMediaId = activeMedia.FirstOrDefault(
                item => string.Equals(item.ClientMediaId, normalizedClientPhotoId, StringComparison.Ordinal)
                        && string.Equals(item.Context, normalizedContext, StringComparison.OrdinalIgnoreCase)
                        && string.Equals(item.ObjectId, normalizedObjectId, StringComparison.Ordinal)
                        && string.Equals(item.ShotKey, normalizedShotKey, StringComparison.OrdinalIgnoreCase));
            if (byClientMediaId is null)
                return null;
        }

        if (byMediaId is not null
            && byClientMediaId is not null
            && !string.Equals(byMediaId.MediaId, byClientMediaId.MediaId, StringComparison.Ordinal))
        {
            return null;
        }

        return byMediaId ?? byClientMediaId;
    }

    private static string? Normalize(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? NormalizeLower(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim().ToLowerInvariant();
}
