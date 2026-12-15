using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanDuringSnapshotValidationPolicy
{
    private const string PhotosCompletionMode = "photos";
    private const string CancelledWithReasonCompletionMode = "cancelled_with_reason";

    public static string? ValidateDuringCompletion(
        IReadOnlyList<ForemanDuringObjectSnapshotDto> objects,
        ForemanCroGasSnapshotDto? normalizedCroGas,
        ForemanDuringTopologySnapshot topology,
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeMedia,
        bool croGasRequired)
    {
        if (objects.Count == 0)
            return "FOREMAN_DURING_SNAPSHOT_MISMATCH";

        var normalizedObjects = objects
            .Where(item => !string.IsNullOrWhiteSpace(item.ObjectId))
            .ToList();
        if (normalizedObjects.Count != objects.Count)
            return "FOREMAN_DURING_SNAPSHOT_MISMATCH";

        var requestedObjectIds = normalizedObjects
            .Select(item => item.ObjectId.Trim())
            .ToHashSet(StringComparer.Ordinal);
        if (requestedObjectIds.Count != normalizedObjects.Count)
            return "FOREMAN_DURING_SNAPSHOT_MISMATCH";

        var existingObjectIds = topology.Objects
            .Select(item => item.ObjectId)
            .ToHashSet(StringComparer.Ordinal);
        if (!requestedObjectIds.SetEquals(existingObjectIds))
            return "FOREMAN_DURING_SNAPSHOT_MISMATCH";
        var topologyByObjectId = topology.Objects.ToDictionary(item => item.ObjectId, StringComparer.Ordinal);

        var latestShotLinks = topology.LatestShots.ToDictionary(
            entry => entry.Key,
            entry => new DuringShotLink(
                entry.Value.ObjectId,
                entry.Value.ShotKey,
                entry.Value.ClientPhotoId,
                entry.Value.MediaId));

        foreach (var item in normalizedObjects)
        {
            var objectId = item.ObjectId.Trim();
            if (!topologyByObjectId.TryGetValue(objectId, out var topologyObject))
                return "FOREMAN_DURING_SNAPSHOT_MISMATCH";

            var isCancelledWithReason = topologyObject.Cancellation is not null;
            if (isCancelledWithReason)
            {
                if (!string.Equals(NormalizeCompletionMode(item.CompletionMode), CancelledWithReasonCompletionMode, StringComparison.Ordinal)
                    || !string.Equals(NormalizeOptional(item.CancellationReason), topologyObject.Cancellation!.Reason, StringComparison.Ordinal))
                    return "FOREMAN_DURING_SNAPSHOT_MISMATCH";

                if (item.ExtraPhotos.Count > 0)
                    return "FOREMAN_DURING_SNAPSHOT_MISMATCH";

                if (HasActiveObjectMedia(activeMedia, objectId))
                    return "FOREMAN_DURING_SNAPSHOT_MISMATCH";

                continue;
            }

            if (!string.Equals(NormalizeCompletionMode(item.CompletionMode), PhotosCompletionMode, StringComparison.Ordinal))
                return "FOREMAN_DURING_SNAPSHOT_MISMATCH";

            var isMissingOnStore = topologyObject.IsMissingOnStore;
            if (!isMissingOnStore)
            {
                if (!ValidateRequiredShot(objectId, ForemanShotKey.Front, item.Front, activeMedia, latestShotLinks))
                    return "FOREMAN_DURING_REQUIRED_SHOT_MISSING";
                if (!ValidateRequiredShot(objectId, ForemanShotKey.Left, item.Left, activeMedia, latestShotLinks))
                    return "FOREMAN_DURING_REQUIRED_SHOT_MISSING";
                if (!ValidateRequiredShot(objectId, ForemanShotKey.Right, item.Right, activeMedia, latestShotLinks))
                    return "FOREMAN_DURING_REQUIRED_SHOT_MISSING";
                if (!ValidateRequiredShot(objectId, ForemanShotKey.Back, item.Back, activeMedia, latestShotLinks))
                    return "FOREMAN_DURING_REQUIRED_SHOT_MISSING";
            }

            var snapshotExtraMedia = new HashSet<string>(StringComparer.Ordinal);
            foreach (var extraPhoto in item.ExtraPhotos)
            {
                var resolvedExtra = ForemanMediaReferenceResolver.Resolve(
                    activeMedia,
                    ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.During),
                    objectId,
                    shotKey: null,
                    extraPhoto.ClientPhotoId,
                    extraPhoto.MediaId);
                if (resolvedExtra is null)
                    return "FOREMAN_DURING_SNAPSHOT_MISMATCH";

                snapshotExtraMedia.Add(resolvedExtra.MediaId);
            }

            var activeExtraMedia = activeMedia
                .Where(media => string.Equals(media.Context, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.During), StringComparison.OrdinalIgnoreCase)
                                && string.Equals(media.ObjectId, objectId, StringComparison.Ordinal)
                                && string.IsNullOrWhiteSpace(media.ShotKey))
                .Select(media => media.MediaId)
                .ToHashSet(StringComparer.Ordinal);
            if (!snapshotExtraMedia.SetEquals(activeExtraMedia))
                return "FOREMAN_DURING_SNAPSHOT_MISMATCH";
        }

        return ValidateCroGasCompletion(normalizedCroGas, activeMedia, croGasRequired);
    }

    public static string? ValidateCroGasSave(
        ForemanCroGasSnapshotDto? normalizedCroGas,
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeMedia,
        bool croGasRequired)
    {
        if (!croGasRequired)
            return null;

        if (normalizedCroGas is null)
            return "FOREMAN_CRO_GAS_REQUIRED";

        if (string.Equals(normalizedCroGas.Mode, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanCroGasMode.DeferredToCoordinator), StringComparison.OrdinalIgnoreCase))
            return null;

        if (!ForemanCroGasSnapshotPolicy.IsValidQuantityKg(normalizedCroGas.QuantityKg))
            return "FOREMAN_CRO_GAS_QUANTITY_INVALID";

        if (normalizedCroGas.Nameplate is not null
            && ForemanCroGasSnapshotPolicy.ResolvePhoto(activeMedia, normalizedCroGas.Nameplate, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Nameplate)) is null)
            return "FOREMAN_CRO_GAS_REQUIRED";

        if (normalizedCroGas.ScaleWithCylinder is not null
            && ForemanCroGasSnapshotPolicy.ResolvePhoto(activeMedia, normalizedCroGas.ScaleWithCylinder, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.ScaleWithCylinder)) is null)
            return "FOREMAN_CRO_GAS_REQUIRED";

        return null;
    }

    private static string? ValidateCroGasCompletion(
        ForemanCroGasSnapshotDto? normalizedCroGas,
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeMedia,
        bool croGasRequired)
    {
        if (!croGasRequired)
            return null;

        if (normalizedCroGas is null)
            return "FOREMAN_CRO_GAS_REQUIRED";

        if (string.Equals(normalizedCroGas.Mode, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanCroGasMode.DeferredToCoordinator), StringComparison.OrdinalIgnoreCase))
            return null;

        if (string.IsNullOrWhiteSpace(normalizedCroGas.QuantityKg))
            return "FOREMAN_CRO_GAS_REQUIRED";
        if (!ForemanCroGasSnapshotPolicy.IsValidQuantityKg(normalizedCroGas.QuantityKg))
            return "FOREMAN_CRO_GAS_QUANTITY_INVALID";

        var resolvedNameplate = ForemanCroGasSnapshotPolicy.ResolvePhoto(activeMedia, normalizedCroGas.Nameplate, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Nameplate));
        var resolvedScaleWithCylinder = ForemanCroGasSnapshotPolicy.ResolvePhoto(activeMedia, normalizedCroGas.ScaleWithCylinder, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.ScaleWithCylinder));
        return resolvedNameplate is null || resolvedScaleWithCylinder is null
            ? "FOREMAN_CRO_GAS_REQUIRED"
            : null;
    }

    private static bool ValidateRequiredShot(
        string objectId,
        ForemanShotKey shotKey,
        ForemanDuringShotSnapshotDto snapshot,
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeMedia,
        IReadOnlyDictionary<(string ObjectId, string ShotKey), DuringShotLink> latestShotLinks)
    {
        var context = ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.During);
        var shotKeyWire = ForemanWorkflowVocabularyWireMapper.ToWire(shotKey);
        var resolvedSnapshot = ForemanMediaReferenceResolver.Resolve(
            activeMedia,
            context,
            objectId,
            shotKeyWire,
            snapshot.ClientPhotoId,
            snapshot.MediaId);
        if (resolvedSnapshot is null)
            return false;

        if (!latestShotLinks.TryGetValue((objectId, shotKeyWire), out var latestLink))
            return false;

        var resolvedLink = ForemanMediaReferenceResolver.Resolve(
            activeMedia,
            context,
            objectId,
            shotKeyWire,
            latestLink.ClientPhotoId,
            latestLink.MediaId);
        return resolvedLink is not null
               && string.Equals(resolvedLink.MediaId, resolvedSnapshot.MediaId, StringComparison.Ordinal);
    }

    private static bool HasActiveObjectMedia(
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeMedia,
        string objectId)
        => activeMedia.Any(
            media => string.Equals(media.Context, ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.During), StringComparison.OrdinalIgnoreCase)
                     && string.Equals(media.ObjectId, objectId, StringComparison.Ordinal));

    private static string NormalizeCompletionMode(string? value)
        => string.IsNullOrWhiteSpace(value) ? PhotosCompletionMode : value.Trim();

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private sealed record DuringShotLink(
        string ObjectId,
        string ShotKey,
        string? ClientPhotoId,
        string? MediaId);
}
