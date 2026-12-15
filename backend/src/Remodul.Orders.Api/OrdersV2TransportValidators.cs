using System.Globalization;
using System.Text;
using System.Text.Json.Nodes;
using Remodul.Orders.Api.Contracts.OrdersV2;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Api;

internal static class OrdersV2TransportValidators
{
    private const int MobileSyncStringMaxLength = 100;
    private const int MobileSyncCreatedAtMaxLength = 64;
    private const int MobileSyncPayloadMaxBytes = 16 * 1024;
    private const int ForemanMediaIdMaxLength = 100;
    private const int ForemanClientMediaIdMaxLength = 100;
    private const int ForemanObjectIdMaxLength = 100;
    private const int ForemanShotKeyMaxLength = 32;
    private const int ForemanMimeMaxLength = 100;
    private const int ForemanSha256MaxLength = 128;
    private const int ForemanMutationIdMaxLength = 100;
    private const int ForemanTagValueMaxLength = 120;
    private const int ForemanWorkflowRequestIdMaxLength = 100;
    private const int ForemanWorkflowNoteMaxLength = 300;
    private const int ForemanWorkflowNameMaxLength = 300;
    private const int ForemanCancellationReasonMinLength = 10;
    private const int ForemanCancellationReasonMaxLength = 500;
    private const int ForemanQuantityKgMaxLength = 32;
    private const int WarehousemanReceiptSlotKeyMaxLength = 32;

    internal static IResult? ValidateMobileSyncBatchRequest(MobileSyncBatchRequest request)
    {
        var validationErrors = new List<(string Field, string Message)>();
        var payloadTooLargeErrors = new List<(string Field, string Message)>();
        var mutations = request.Mutations ?? [];

        for (var index = 0; index < mutations.Count; index++)
        {
            var mutation = mutations[index];
            AddOptionalMaxLength(validationErrors, BuildMutationFieldPath(index, "mutationId"), mutation.MutationId, MobileSyncStringMaxLength);
            AddOptionalMaxLength(validationErrors, BuildMutationFieldPath(index, "deviceId"), mutation.DeviceId, MobileSyncStringMaxLength);
            AddCreatedAtValidation(validationErrors, BuildMutationFieldPath(index, "createdAt"), mutation.CreatedAt);
            AddPayloadStringMaxLength(validationErrors, index, mutation.Payload, "syncRefId");
            AddPayloadStringMaxLength(validationErrors, index, mutation.Payload, "duringObjectId");
            AddPayloadSizeValidation(payloadTooLargeErrors, index, mutation.Payload);
        }

        var validationResult = OrdersValidationProblemFactory.ValidationRequired(validationErrors);
        if (validationResult is not null)
            return validationResult;

        return payloadTooLargeErrors.Count > 0
            ? OrdersValidationProblemFactory.PayloadTooLarge(payloadTooLargeErrors)
            : null;
    }

    internal static IResult? ValidateWarehousemanReceiptSlotKey(string slotKey)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "slotKey", slotKey, WarehousemanReceiptSlotKeyMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanMediaInitRequest(InitForemanMediaRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "clientMediaId", request.ClientMediaId, ForemanClientMediaIdMaxLength);
        AddOptionalMaxLength(errors, "objectId", request.ObjectId, ForemanObjectIdMaxLength);
        AddOptionalMaxLength(errors, "shotKey", request.ShotKey, ForemanShotKeyMaxLength);
        AddOptionalMaxLength(errors, "mime", request.Mime, ForemanMimeMaxLength);
        AddOptionalMaxLength(errors, "sha256", request.Sha256, ForemanSha256MaxLength);
        AddOptionalMaxLength(errors, "mutationId", request.MutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanMediaId(string mediaId)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "mediaId", mediaId, ForemanMediaIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanMediaTaggingRequest(
        string mediaId,
        string? mutationId,
        string? tagValue,
        List<ForemanPhotoTagRequest>? additionalTags)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "mediaId", mediaId, ForemanMediaIdMaxLength);
        AddOptionalMaxLength(errors, "mutationId", mutationId, ForemanMutationIdMaxLength);
        AddOptionalMaxLength(errors, "tagValue", tagValue, ForemanTagValueMaxLength);

        if (additionalTags is not null)
        {
            for (var index = 0; index < additionalTags.Count; index++)
            {
                AddOptionalMaxLength(errors, $"additionalTags[{index}].value", additionalTags[index].Value, ForemanTagValueMaxLength);
            }
        }

        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanMediaReplacementRequest(
        string mediaId,
        string? replacementMediaId,
        string? mutationId,
        string? tagValue,
        List<ForemanPhotoTagRequest>? additionalTags)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "mediaId", mediaId, ForemanMediaIdMaxLength);
        if (string.IsNullOrWhiteSpace(replacementMediaId))
            errors.Add(("replacementMediaId", "Required."));
        AddOptionalMaxLength(errors, "replacementMediaId", replacementMediaId, ForemanMediaIdMaxLength);
        AddOptionalMaxLength(errors, "mutationId", mutationId, ForemanMutationIdMaxLength);
        AddOptionalMaxLength(errors, "tagValue", tagValue, ForemanTagValueMaxLength);

        if (additionalTags is not null)
        {
            for (var index = 0; index < additionalTags.Count; index++)
            {
                AddOptionalMaxLength(errors, $"additionalTags[{index}].value", additionalTags[index].Value, ForemanTagValueMaxLength);
            }
        }

        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanMediaArchiveRequest(
        string mediaId,
        string? replacementMediaId,
        string? mutationId)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "mediaId", mediaId, ForemanMediaIdMaxLength);
        AddOptionalMaxLength(errors, "replacementMediaId", replacementMediaId, ForemanMediaIdMaxLength);
        AddOptionalMaxLength(errors, "mutationId", mutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateUploadContentLength(long? contentLength)
        => contentLength is > ForemanMediaLimits.MaxBytes
            ? OrdersValidationProblemFactory.PayloadTooLarge(
                "content",
                $"Binary content must not exceed {ForemanMediaLimits.MaxBytes} bytes.")
            : null;

    internal static IResult? ValidateForemanIssueRequest(string? note, string? mutationId)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "note", note, ForemanWorkflowNoteMaxLength);
        AddOptionalMaxLength(errors, "mutationId", mutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanScopeDecisionRequest(string requestId, string? note, string? mutationId)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "requestId", requestId, ForemanWorkflowRequestIdMaxLength);
        AddOptionalMaxLength(errors, "note", note, ForemanWorkflowNoteMaxLength);
        AddOptionalMaxLength(errors, "mutationId", mutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanDuringObjectRequest(UpsertForemanDuringObjectRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "objectId", request.ObjectId, ForemanObjectIdMaxLength);
        AddOptionalMaxLength(errors, "name", request.Name, ForemanWorkflowNameMaxLength);
        AddOptionalMaxLength(errors, "mutationId", request.MutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanDuringObjectCancellationRequest(
        string objectId,
        CancelForemanDuringObjectRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "objectId", objectId, ForemanObjectIdMaxLength);
        AddOptionalMaxLength(errors, "mutationId", request.MutationId, ForemanMutationIdMaxLength);

        var reason = request.Reason?.Trim();
        if (string.IsNullOrWhiteSpace(reason))
        {
            errors.Add(("reason", "Required."));
        }
        else
        {
            if (reason.Length < ForemanCancellationReasonMinLength)
                errors.Add(("reason", $"Minimum length is {ForemanCancellationReasonMinLength}."));
            if (reason.Length > ForemanCancellationReasonMaxLength)
                errors.Add(("reason", $"Maximum length is {ForemanCancellationReasonMaxLength}."));
            if (reason.Contains('<', StringComparison.Ordinal) || reason.Contains('>', StringComparison.Ordinal))
                errors.Add(("reason", "HTML is not supported."));
        }

        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanDuringObjectRestoreRequest(
        string objectId,
        RestoreForemanDuringObjectRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "objectId", objectId, ForemanObjectIdMaxLength);
        AddOptionalMaxLength(errors, "mutationId", request.MutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanDuringObjectDeleteRequest(
        string objectId,
        DeleteForemanDuringObjectRequest? request)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "objectId", objectId, ForemanObjectIdMaxLength);
        AddOptionalMaxLength(errors, "mutationId", request?.MutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanDuringShotRequest(
        string objectId,
        string shotKey,
        UpsertForemanDuringShotRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "objectId", objectId, ForemanObjectIdMaxLength);
        AddOptionalMaxLength(errors, "shotKey", shotKey, ForemanShotKeyMaxLength);
        AddOptionalMaxLength(errors, "clientPhotoId", request.ClientPhotoId, ForemanClientMediaIdMaxLength);
        AddOptionalMaxLength(errors, "mediaId", request.MediaId, ForemanMediaIdMaxLength);
        AddOptionalMaxLength(errors, "mutationId", request.MutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanSubmitRequest(List<string>? activeClientMediaIds, string? mutationId)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "mutationId", mutationId, ForemanMutationIdMaxLength);

        if (activeClientMediaIds is not null)
        {
            for (var index = 0; index < activeClientMediaIds.Count; index++)
            {
                AddOptionalMaxLength(errors, $"activeClientMediaIds[{index}]", activeClientMediaIds[index], ForemanClientMediaIdMaxLength);
            }
        }

        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateOptionalMutationId(string? mutationId)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "mutationId", mutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanDuringCompleteRequest(CompleteForemanDuringWorkflowRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "mutationId", request.MutationId, ForemanMutationIdMaxLength);

        if (request.CroGas is not null)
        {
            AddOptionalMaxLength(errors, "croGas.mode", request.CroGas.Mode, ForemanShotKeyMaxLength);
            AddOptionalMaxLength(errors, "croGas.quantityKg", request.CroGas.QuantityKg, ForemanQuantityKgMaxLength);
            AddCroGasPhotoValidation(errors, "croGas.nameplate", request.CroGas.Nameplate);
            AddCroGasPhotoValidation(errors, "croGas.scaleWithCylinder", request.CroGas.ScaleWithCylinder);
        }

        if (request.Objects is not null)
        {
            for (var index = 0; index < request.Objects.Count; index++)
            {
                var item = request.Objects[index];
                AddOptionalMaxLength(errors, $"objects[{index}].objectId", item.ObjectId, ForemanObjectIdMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].front.clientPhotoId", item.Front.ClientPhotoId, ForemanClientMediaIdMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].front.mediaId", item.Front.MediaId, ForemanMediaIdMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].left.clientPhotoId", item.Left.ClientPhotoId, ForemanClientMediaIdMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].left.mediaId", item.Left.MediaId, ForemanMediaIdMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].right.clientPhotoId", item.Right.ClientPhotoId, ForemanClientMediaIdMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].right.mediaId", item.Right.MediaId, ForemanMediaIdMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].back.clientPhotoId", item.Back.ClientPhotoId, ForemanClientMediaIdMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].back.mediaId", item.Back.MediaId, ForemanMediaIdMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].completionMode", item.CompletionMode, ForemanShotKeyMaxLength);
                AddOptionalMaxLength(errors, $"objects[{index}].cancellationReason", item.CancellationReason, ForemanCancellationReasonMaxLength);

                if (item.ExtraPhotos is null)
                    continue;

                for (var extraIndex = 0; extraIndex < item.ExtraPhotos.Count; extraIndex++)
                {
                    var extra = item.ExtraPhotos[extraIndex];
                    AddOptionalMaxLength(errors, $"objects[{index}].extraPhotos[{extraIndex}].clientPhotoId", extra.ClientPhotoId, ForemanClientMediaIdMaxLength);
                    AddOptionalMaxLength(errors, $"objects[{index}].extraPhotos[{extraIndex}].mediaId", extra.MediaId, ForemanMediaIdMaxLength);
                }
            }
        }

        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanDuringCroGasRequest(SaveForemanDuringCroGasRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "mode", request.Mode, ForemanShotKeyMaxLength);
        AddOptionalMaxLength(errors, "quantityKg", request.QuantityKg, ForemanQuantityKgMaxLength);
        AddCroGasPhotoValidation(errors, "nameplate", request.Nameplate);
        AddCroGasPhotoValidation(errors, "scaleWithCylinder", request.ScaleWithCylinder);
        AddOptionalMaxLength(errors, "mutationId", request.MutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanAdditionalNoteRequest(AddForemanAdditionalNoteRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        if (string.IsNullOrWhiteSpace(request.Body))
            errors.Add(("body", "Required."));
        AddOptionalMaxLength(errors, "body", request.Body, ForemanWorkflowNoteMaxLength);

        if (string.IsNullOrWhiteSpace(request.MutationId))
            errors.Add(("mutationId", "Required."));
        AddOptionalMaxLength(errors, "mutationId", request.MutationId, ForemanMutationIdMaxLength);

        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateClearForemanDuringCroGasRequest(ClearForemanDuringCroGasRequest request)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "mutationId", request.MutationId, ForemanMutationIdMaxLength);
        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static IResult? ValidateForemanDecisionRequest(string? decision, string? note, string? mutationId)
    {
        var errors = new List<(string Field, string Message)>();
        AddOptionalMaxLength(errors, "note", note, ForemanWorkflowNoteMaxLength);
        AddOptionalMaxLength(errors, "mutationId", mutationId, ForemanMutationIdMaxLength);

        if (string.Equals(decision?.Trim(), "rejected", StringComparison.OrdinalIgnoreCase)
            && string.IsNullOrWhiteSpace(note))
        {
            errors.Add(("note", "Required when decision is rejected."));
        }

        return OrdersValidationProblemFactory.ValidationRequired(errors);
    }

    internal static ForemanCroGasPhotoSnapshotDto? MapCroGasPhotoSnapshot(ForemanCroGasPhotoSnapshotRequest? photo)
        => photo is null
            ? null
            : new ForemanCroGasPhotoSnapshotDto(
                string.IsNullOrWhiteSpace(photo.ClientPhotoId) ? null : photo.ClientPhotoId.Trim(),
                string.IsNullOrWhiteSpace(photo.MediaId) ? null : photo.MediaId.Trim());

    private static void AddOptionalMaxLength(List<(string Field, string Message)> errors, string field, string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
            return;

        if (value.Trim().Length > maxLength)
            errors.Add((field, $"Maximum length is {maxLength}."));
    }

    private static void AddCreatedAtValidation(List<(string Field, string Message)> errors, string field, string? createdAt)
    {
        if (string.IsNullOrWhiteSpace(createdAt))
            return;

        var normalized = createdAt.Trim();
        if (normalized.Length > MobileSyncCreatedAtMaxLength)
        {
            errors.Add((field, $"Maximum length is {MobileSyncCreatedAtMaxLength}."));
            return;
        }

        if (!DateTimeOffset.TryParseExact(
                normalized,
                "yyyy-MM-dd'T'HH:mm:ss.FFFFFFFK",
                CultureInfo.InvariantCulture,
                DateTimeStyles.RoundtripKind,
                out _))
        {
            errors.Add((field, "Expected ISO 8601 timestamp."));
        }
    }

    private static void AddPayloadStringMaxLength(List<(string Field, string Message)> errors, int index, JsonObject? payload, string propertyName)
    {
        var value = ReadPayloadString(payload, propertyName);
        AddOptionalMaxLength(errors, BuildPayloadFieldPath(index, propertyName), value, MobileSyncStringMaxLength);
    }

    private static void AddPayloadSizeValidation(List<(string Field, string Message)> errors, int index, JsonObject? payload)
    {
        if (payload is null)
            return;

        var bytes = Encoding.UTF8.GetByteCount(payload.ToJsonString());
        if (bytes > MobileSyncPayloadMaxBytes)
            errors.Add((BuildMutationFieldPath(index, "payload"), $"Payload must not exceed {MobileSyncPayloadMaxBytes} bytes."));
    }

    private static string? ReadPayloadString(JsonObject? payload, string propertyName)
    {
        if (payload is null || !payload.TryGetPropertyValue(propertyName, out var node) || node is null)
            return null;

        if (node is JsonValue value && value.TryGetValue<string>(out var text))
            return text;

        return null;
    }

    private static void AddCroGasPhotoValidation(
        List<(string Field, string Message)> errors,
        string fieldPrefix,
        ForemanCroGasPhotoSnapshotRequest? photo)
    {
        if (photo is null)
            return;

        AddOptionalMaxLength(errors, $"{fieldPrefix}.clientPhotoId", photo.ClientPhotoId, ForemanClientMediaIdMaxLength);
        AddOptionalMaxLength(errors, $"{fieldPrefix}.mediaId", photo.MediaId, ForemanMediaIdMaxLength);
    }

    private static string BuildMutationFieldPath(int index, string propertyName)
        => $"mutations[{index}].{propertyName}";

    private static string BuildPayloadFieldPath(int index, string propertyName)
        => $"mutations[{index}].payload.{propertyName}";
}
