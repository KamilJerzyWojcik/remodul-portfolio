using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanWorkflowMediaSnapshotPolicy
{
    public static List<string> NormalizeClientMediaIds(IReadOnlyList<string> activeClientMediaIds)
        => activeClientMediaIds
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Select(id => id.Trim())
            .Distinct(StringComparer.Ordinal)
            .OrderBy(id => id, StringComparer.Ordinal)
            .ToList();

    public static bool MatchesClientMediaSnapshot(
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeMedia,
        IReadOnlyList<string> activeClientMediaIds)
    {
        var actualClientMediaIds = activeMedia
            .Where(item => !string.IsNullOrWhiteSpace(item.ClientMediaId))
            .Select(item => item.ClientMediaId!)
            .Distinct(StringComparer.Ordinal)
            .OrderBy(id => id, StringComparer.Ordinal)
            .ToList();

        return actualClientMediaIds.SequenceEqual(activeClientMediaIds, StringComparer.Ordinal);
    }

    public static object[] BuildBeforeSubmitSnapshotPhotos(
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeBeforeMedia,
        IReadOnlyList<string> normalizedActiveClientMediaIds)
        => BuildSubmitSnapshotPhotos(activeBeforeMedia, normalizedActiveClientMediaIds, ResolveBeforeSnapshotLabel);

    public static object[] BuildSubmitSnapshotPhotos(
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeMedia,
        IReadOnlyList<string> normalizedActiveClientMediaIds,
        Func<ForemanCompletedMediaSnapshot, string?> resolveLabel)
    {
        var mediaByClientId = activeMedia
            .Where(item => !string.IsNullOrWhiteSpace(item.ClientMediaId))
            .ToDictionary(item => item.ClientMediaId!, item => item, StringComparer.Ordinal);
        var mediaById = activeMedia.ToDictionary(item => item.MediaId, item => item, StringComparer.Ordinal);
        var resolved = new List<ForemanCompletedMediaSnapshot>(normalizedActiveClientMediaIds.Count);
        var seen = new HashSet<string>(StringComparer.Ordinal);

        foreach (var snapshotId in normalizedActiveClientMediaIds)
        {
            if (string.IsNullOrWhiteSpace(snapshotId))
                continue;

            if (!mediaByClientId.TryGetValue(snapshotId, out var photo) && !mediaById.TryGetValue(snapshotId, out photo))
                continue;

            if (seen.Add(photo.MediaId))
                resolved.Add(photo);
        }

        return resolved
            .Select((photo, index) => new
            {
                mediaId = photo.MediaId,
                clientMediaId = photo.ClientMediaId,
                tagKind = photo.TagKind,
                tagValue = photo.TagValue,
                label = resolveLabel(photo),
                additionalTags = photo.AdditionalTags.Select(tag => new
                {
                    kind = tag.Kind,
                    value = tag.Value,
                }).ToArray(),
                storedPath = photo.StoredPath,
                contentType = photo.ContentType,
                size = photo.Size,
                completedAt = photo.CompletedAt.ToString("O"),
                ordinal = index,
            })
            .ToArray();
    }

    private static string ResolveBeforeSnapshotLabel(ForemanCompletedMediaSnapshot photo)
    {
        if (!string.IsNullOrWhiteSpace(photo.TagValue))
            return photo.TagValue!;

        if (photo.AdditionalTags.Count > 0 && !string.IsNullOrWhiteSpace(photo.AdditionalTags[0].Value))
            return photo.AdditionalTags[0].Value;

        return !string.IsNullOrWhiteSpace(photo.ClientMediaId) ? photo.ClientMediaId! : photo.MediaId;
    }
}
