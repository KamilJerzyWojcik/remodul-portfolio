using System.Text.Json.Nodes;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanMobileSyncPayloadNormalizer
{
    public static bool TryNormalize(
        ForemanMobileSyncMutationType mutationType,
        JsonObject? payload,
        out JsonObject normalizedPayload)
    {
        normalizedPayload = new JsonObject();
        if (payload is null)
            return false;

        var operation = ReadString(payload, "operation");
        var syncRefId = ReadString(payload, "syncRefId");
        if (string.IsNullOrWhiteSpace(operation) || string.IsNullOrWhiteSpace(syncRefId))
            return false;

        if (mutationType == ForemanMobileSyncMutationType.Photo)
            return TryNormalizePhotoPayload(payload, operation, syncRefId, out normalizedPayload);

        if (mutationType == ForemanMobileSyncMutationType.Workflow)
            return TryNormalizeWorkflowPayload(payload, operation, syncRefId, out normalizedPayload);

        return false;
    }

    public static string? ReadString(JsonObject payload, string propertyName)
    {
        if (!payload.TryGetPropertyValue(propertyName, out var node) || node is null)
            return null;

        if (node is JsonValue value && value.TryGetValue<string>(out var text))
            return string.IsNullOrWhiteSpace(text) ? null : text.Trim();

        return null;
    }

    public static string? ReadNestedString(JsonObject payload, string objectName, string propertyName)
    {
        if (!payload.TryGetPropertyValue(objectName, out var node) || node is not JsonObject nested)
            return null;

        return ReadString(nested, propertyName);
    }

    public static bool ReadBool(JsonObject payload, string propertyName)
    {
        if (!payload.TryGetPropertyValue(propertyName, out var node) || node is null)
            return false;

        return node switch
        {
            JsonValue value when value.TryGetValue<bool>(out var parsedBool) => parsedBool,
            JsonValue value when value.TryGetValue<string>(out var parsedText) && bool.TryParse(parsedText, out var parsedFromText) => parsedFromText,
            _ => false,
        };
    }

    private static bool TryNormalizePhotoPayload(
        JsonObject payload,
        string operation,
        string syncRefId,
        out JsonObject normalizedPayload)
    {
        normalizedPayload = new JsonObject();
        if (!ForemanWorkflowVocabularyWireMapper.IsPhotoCaptureOperation(operation))
            return false;

        var contextText = ReadString(payload, "context");
        if (string.IsNullOrWhiteSpace(contextText)
            || !ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(contextText, out var context)
            || !ForemanWorkflowVocabularyWireMapper.IsMobileSyncPhotoContext(context))
            return false;

        var duringObjectId = ReadString(payload, "duringObjectId");
        var duringShotKeyText = ReadString(payload, "duringShotKey");
        var duringPhotoKindText = ReadString(payload, "duringPhotoKind");
        ForemanShotKey? duringShotKey = null;
        ForemanDuringPhotoKind? duringPhotoKind = null;
        if (context == ForemanMediaContext.During)
        {
            if (string.IsNullOrWhiteSpace(duringObjectId))
                return false;

            if (string.IsNullOrWhiteSpace(duringPhotoKindText) && !string.IsNullOrWhiteSpace(duringShotKeyText))
                duringPhotoKind = ForemanDuringPhotoKind.Required;
            else if (!string.IsNullOrWhiteSpace(duringPhotoKindText)
                     && ForemanWorkflowVocabularyWireMapper.TryParseDuringPhotoKind(duringPhotoKindText, out var parsedPhotoKind))
                duringPhotoKind = parsedPhotoKind;

            if (!duringPhotoKind.HasValue)
                return false;

            if (duringPhotoKind == ForemanDuringPhotoKind.Required)
            {
                if (string.IsNullOrWhiteSpace(duringShotKeyText)
                    || !ForemanWorkflowVocabularyWireMapper.TryParseShotKey(duringShotKeyText, out var parsedShotKey)
                    || !ForemanWorkflowVocabularyWireMapper.IsDuringShot(parsedShotKey))
                    return false;

                duringShotKey = parsedShotKey;
            }
            else
            {
                if (!string.IsNullOrWhiteSpace(duringShotKeyText))
                    return false;
            }
        }
        else if (context == ForemanMediaContext.DuringCro)
        {
            var croGasShotKeyText = ReadString(payload, "croGasShotKey");
            if (string.IsNullOrWhiteSpace(croGasShotKeyText)
                || !ForemanWorkflowVocabularyWireMapper.TryParseShotKey(croGasShotKeyText, out var croGasShotKey)
                || !ForemanWorkflowVocabularyWireMapper.IsCroGasShot(croGasShotKey))
                return false;

            normalizedPayload = new JsonObject
            {
                ["operation"] = ForemanWorkflowVocabularyWireMapper.PhotoCaptureOperationWire,
                ["syncRefId"] = syncRefId.Trim(),
                ["context"] = ForemanWorkflowVocabularyWireMapper.ToWire(context),
                ["duringObjectId"] = null,
                ["duringShotKey"] = null,
                ["duringPhotoKind"] = null,
                ["croGasShotKey"] = ForemanWorkflowVocabularyWireMapper.ToWire(croGasShotKey),
            };
            return true;
        }
        else
        {
            duringObjectId = null;
            duringShotKey = null;
            duringPhotoKind = null;
        }

        normalizedPayload = new JsonObject
        {
            ["operation"] = ForemanWorkflowVocabularyWireMapper.PhotoCaptureOperationWire,
            ["syncRefId"] = syncRefId.Trim(),
            ["context"] = ForemanWorkflowVocabularyWireMapper.ToWire(context),
            ["duringObjectId"] = duringObjectId,
            ["duringShotKey"] = duringShotKey.HasValue ? ForemanWorkflowVocabularyWireMapper.ToWire(duringShotKey.Value) : null,
            ["duringPhotoKind"] = duringPhotoKind.HasValue ? ForemanWorkflowVocabularyWireMapper.ToWire(duringPhotoKind.Value) : null,
        };
        return true;
    }

    private static bool TryNormalizeWorkflowPayload(
        JsonObject payload,
        string operation,
        string syncRefId,
        out JsonObject normalizedPayload)
    {
        normalizedPayload = new JsonObject();
        if (!ForemanWorkflowVocabularyWireMapper.TryParseMobileSyncWorkflowOperation(operation, out var workflowOperation))
            return false;

        var normalized = new JsonObject
        {
            ["operation"] = ForemanWorkflowVocabularyWireMapper.ToWire(workflowOperation),
            ["syncRefId"] = syncRefId.Trim(),
        };

        if (workflowOperation == ForemanMobileSyncWorkflowOperation.DuringObjectUpsert)
        {
            var duringObjectId = ReadString(payload, "duringObjectId");
            var name = ReadString(payload, "name");
            if (string.IsNullOrWhiteSpace(duringObjectId) || string.IsNullOrWhiteSpace(name))
                return false;

            normalized["duringObjectId"] = duringObjectId.Trim();
            normalized["name"] = name.Trim();
            if (payload.TryGetPropertyValue("isClientWarehouse", out var isClientWarehouseNode) && isClientWarehouseNode is not null)
                normalized["isClientWarehouse"] = ReadBool(payload, "isClientWarehouse");
        }

        if (workflowOperation == ForemanMobileSyncWorkflowOperation.CroGasUpsert)
        {
            var modeText = ReadString(payload, "mode");
            if (string.IsNullOrWhiteSpace(modeText)
                || !ForemanWorkflowVocabularyWireMapper.TryParseCroGasMode(modeText, out var mode))
                return false;

            normalized["mode"] = ForemanWorkflowVocabularyWireMapper.ToWire(mode);
            normalized["quantityKg"] = ReadString(payload, "quantityKg");
            normalized["nameplate"] = BuildNormalizedCroGasPhotoPayload(payload, "nameplate");
            normalized["scaleWithCylinder"] = BuildNormalizedCroGasPhotoPayload(payload, "scaleWithCylinder");
        }

        if (workflowOperation == ForemanMobileSyncWorkflowOperation.IssueScopeReported)
        {
            var scopeTypeText = ReadString(payload, "scopeType");
            if (string.IsNullOrWhiteSpace(scopeTypeText)
                || !ForemanWorkflowVocabularyWireMapper.TryParseScopeIssueType(scopeTypeText, out var scopeType))
                return false;

            normalized["scopeType"] = ForemanWorkflowVocabularyWireMapper.ToWire(scopeType);
        }

        normalizedPayload = normalized;
        return true;
    }

    private static JsonObject? BuildNormalizedCroGasPhotoPayload(JsonObject payload, string propertyName)
    {
        if (!payload.TryGetPropertyValue(propertyName, out var node) || node is not JsonObject photo)
            return null;

        var clientPhotoId = ReadString(photo, "clientPhotoId");
        var mediaId = ReadString(photo, "mediaId");
        return clientPhotoId is null && mediaId is null
            ? null
            : new JsonObject
            {
                ["clientPhotoId"] = clientPhotoId,
                ["mediaId"] = mediaId,
            };
    }
}
