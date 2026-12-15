using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanCroGasSnapshotPolicy
{
    private static readonly char[] DecimalSeparators = ['.', ','];

    public static ForemanCroGasSnapshotDto? Normalize(ForemanCroGasSnapshotDto? croGas)
    {
        if (croGas is null || string.IsNullOrWhiteSpace(croGas.Mode))
            return null;

        var normalizedMode = croGas.Mode.Trim().ToLowerInvariant();
        if (!ForemanWorkflowVocabularyWireMapper.TryParseCroGasMode(normalizedMode, out var mode))
            return null;

        return new ForemanCroGasSnapshotDto(
            ForemanWorkflowVocabularyWireMapper.ToWire(mode),
            string.IsNullOrWhiteSpace(croGas.QuantityKg) ? null : croGas.QuantityKg.Trim(),
            NormalizePhoto(croGas.Nameplate),
            NormalizePhoto(croGas.ScaleWithCylinder));
    }

    public static ForemanCompletedMediaSnapshot? ResolvePhoto(
        IReadOnlyList<ForemanCompletedMediaSnapshot> activeMedia,
        ForemanCroGasPhotoSnapshotDto? photo,
        string shotKey)
        => photo is null
            ? null
            : ForemanMediaReferenceResolver.Resolve(
                activeMedia,
                ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.DuringCro),
                objectId: null,
                shotKey,
                photo.ClientPhotoId,
                photo.MediaId);

    public static object? BuildPayload(ForemanCroGasSnapshotDto? croGas)
        => croGas is null
            ? null
            : new
            {
                mode = croGas.Mode,
                quantityKg = croGas.QuantityKg,
                nameplate = BuildPhotoPayload(croGas.Nameplate),
                scaleWithCylinder = BuildPhotoPayload(croGas.ScaleWithCylinder),
            };

    public static bool IsValidQuantityKg(string? quantityKg)
    {
        if (string.IsNullOrWhiteSpace(quantityKg))
            return true;

        var value = quantityKg.Trim();
        if (value.Count(static c => c is '.' or ',') > 1)
            return false;

        var parts = value.Split(DecimalSeparators, StringSplitOptions.None);
        return parts.Length is 1 or 2
               && parts.All(static part => part.Length > 0 && part.All(IsAsciiDigit));
    }

    private static bool IsAsciiDigit(char value)
        => value is >= '0' and <= '9';

    public static object? BuildPhotoPayload(ForemanCroGasPhotoSnapshotDto? photo)
        => photo is null
            ? null
            : new
            {
                clientPhotoId = photo.ClientPhotoId,
                mediaId = photo.MediaId,
            };

    public static JsonObject? BuildNormalizedPhotoPayload(JsonObject payload, string propertyName)
    {
        if (!payload.TryGetPropertyValue(propertyName, out var node) || node is not JsonObject photo)
            return null;

        return new JsonObject
        {
            ["clientPhotoId"] = ReadString(photo, "clientPhotoId"),
            ["mediaId"] = ReadString(photo, "mediaId"),
        };
    }

    private static ForemanCroGasPhotoSnapshotDto? NormalizePhoto(ForemanCroGasPhotoSnapshotDto? photo)
    {
        if (photo is null)
            return null;

        var clientPhotoId = string.IsNullOrWhiteSpace(photo.ClientPhotoId) ? null : photo.ClientPhotoId.Trim();
        var mediaId = string.IsNullOrWhiteSpace(photo.MediaId) ? null : photo.MediaId.Trim();
        return clientPhotoId is null && mediaId is null
            ? null
            : new ForemanCroGasPhotoSnapshotDto(clientPhotoId, mediaId);
    }

    private static string? ReadString(JsonObject payload, string key)
    {
        if (!payload.TryGetPropertyValue(key, out var node) || node is null)
            return null;

        return node.GetValueKind() == System.Text.Json.JsonValueKind.String
            ? node.GetValue<string>()?.Trim()
            : null;
    }
}
