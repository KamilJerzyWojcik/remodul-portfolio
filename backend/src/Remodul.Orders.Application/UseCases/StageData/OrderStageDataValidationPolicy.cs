using System.Text.Json.Nodes;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.StageData;

internal static class OrderStageDataValidationPolicy
{
    internal const int OrderLocationMaxLength = 300;
    internal const int OrderSapNumberMaxLength = 100;
    private const int StageShortTextMaxLength = 300;
    private const int StageLongTextMaxLength = 500;
    private const int StageNotesMaxLength = 2000;
    private const int StageUrlMaxLength = 2048;
    private const int StageAmountMaxLength = 32;
    private const int SpecialistContactMaxLength = 200;

    internal static List<(string Field, string Message)> ValidateStagePayload(string normalizedStage, JsonObject payload)
    {
        var errors = new List<(string Field, string Message)>();

        if (normalizedStage == "Inicjalizacja")
        {
            AddRequiredStageText(errors, "location", payload, OrderLocationMaxLength);
            AddRequiredStageText(errors, "specialistContact", payload, SpecialistContactMaxLength);
            AddRequiredStageText(errors, "sapNumber", payload, OrderSapNumberMaxLength);
            AddRequiredStageText(errors, "executionDate", payload, 32);

            var partnerId = OrderStageDataPayloadRules.GetOptionalString(payload, "partnerId");
            if (string.IsNullOrWhiteSpace(partnerId))
                errors.Add(("partnerId", "Required."));
            else if (!Guid.TryParse(partnerId, out _))
                errors.Add(("partnerId", "Invalid value."));

            var executionDate = OrderStageDataPayloadRules.GetOptionalString(payload, "executionDate");
            if (!string.IsNullOrWhiteSpace(executionDate)
                && !DateOnly.TryParseExact(executionDate, "yyyy-MM-dd", null, System.Globalization.DateTimeStyles.None, out _))
            {
                errors.Add(("executionDate", "Expected format: yyyy-MM-dd."));
            }
        }

        if (normalizedStage == "ZbieranieInformacji")
        {
            AddActivityDescription(errors, payload);
            AddStageText(errors, "keysLocation", payload, StageLongTextMaxLength);
            AddStageUrl(errors, "oldTechnologyPdf", payload);
            AddStageUrl(errors, "newTechnologyPdf", payload);
            AddStageText(errors, "workGuidelines", payload, StageLongTextMaxLength);
            AddStageText(errors, "copperInstallationScope", payload, StageLongTextMaxLength);
            AddStageText(errors, "aggregatesLocation", payload, StageLongTextMaxLength);
            AddStageText(errors, "crewWorkLimitations", payload, StageLongTextMaxLength);
            AddStageText(errors, "itemsToTake", payload, StageLongTextMaxLength);
            AddStageText(errors, "itemsToWarehouse", payload, StageLongTextMaxLength);
            AddStageText(errors, "additionalInformation", payload, StageNotesMaxLength);
            AddStageText(errors, "foreman", payload, StageShortTextMaxLength);
            AddStageText(errors, "workers", payload, StageLongTextMaxLength);
            AddStageAmount(errors, "estimatedAmount", payload);
            AddWarehouseRequestedObjects(errors, payload);
        }

        if (normalizedStage == "WRealizacji")
        {
            AddStageAmount(errors, "demolitionAmount", payload);
            AddStageUrl(errors, "workDocumentationPdf", payload);
            AddStageText(errors, "foreman", payload, StageShortTextMaxLength);
            AddStageText(errors, "workers", payload, StageLongTextMaxLength);
            AddStageInvoiceFlag(errors, "invoiceIssued", payload);
        }

        if (normalizedStage == "WystawianieFaktury")
            AddStageInvoiceFlag(errors, "invoiceIssued", payload);

        return errors;
    }

    internal static List<(string Field, string Message)> ValidateRequiredFields(string normalizedStage, JsonObject payload)
    {
        var requiredFields = normalizedStage switch
        {
            "Inicjalizacja" => ["location", "specialistContact", "partnerId", "sapNumber", "executionDate"],
            "WRealizacji" => ["workDocumentationPdf"],
            "WystawianieFaktury" => ["invoiceIssued"],
            _ => Array.Empty<string>(),
        };

        var validationErrors = new List<(string Field, string Message)>();
        foreach (var field in requiredFields)
        {
            var value = payload[field]?.ToString();
            if (string.IsNullOrWhiteSpace(value))
                validationErrors.Add((field, "Required."));
        }

        return validationErrors;
    }

    private static void AddRequiredStageText(List<(string Field, string Message)> errors, string field, JsonObject payload, int maxLength)
    {
        var value = OrderStageDataPayloadRules.GetOptionalString(payload, field);
        if (string.IsNullOrWhiteSpace(value))
        {
            errors.Add((field, "Required."));
            return;
        }

        if (value.Length > maxLength)
            errors.Add((field, $"Maximum length is {maxLength}."));
    }

    private static void AddStageText(List<(string Field, string Message)> errors, string field, JsonObject payload, int maxLength)
    {
        var value = OrderStageDataPayloadRules.GetOptionalString(payload, field);
        if (!string.IsNullOrWhiteSpace(value) && value.Length > maxLength)
            errors.Add((field, $"Maximum length is {maxLength}."));
    }

    private static void AddActivityDescription(List<(string Field, string Message)> errors, JsonObject payload)
    {
        var value = OrderStageDataPayloadRules.GetOptionalString(payload, "activityDescription");
        if (string.IsNullOrWhiteSpace(value))
            return;

        if (!OrderStageActivityDescriptionValues.IsValid(value))
            errors.Add(("activityDescription", "Invalid value."));
    }

    private static void AddStageUrl(List<(string Field, string Message)> errors, string field, JsonObject payload)
    {
        var value = OrderStageDataPayloadRules.GetOptionalString(payload, field);
        if (string.IsNullOrWhiteSpace(value))
            return;

        if (value.Length > StageUrlMaxLength)
            errors.Add((field, $"Maximum length is {StageUrlMaxLength}."));

        var isHttpUrl =
            Uri.TryCreate(value, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
        if (!isHttpUrl)
            errors.Add((field, "Invalid format."));
    }

    private static void AddStageAmount(List<(string Field, string Message)> errors, string field, JsonObject payload)
    {
        var value = OrderStageDataPayloadRules.GetOptionalString(payload, field);
        if (string.IsNullOrWhiteSpace(value))
            return;

        if (value.Length > StageAmountMaxLength)
            errors.Add((field, $"Maximum length is {StageAmountMaxLength}."));

        if (!OrderStageDataPayloadRules.TryParseInvariantAmount(value))
            errors.Add((field, "Invalid value."));
    }

    private static void AddStageInvoiceFlag(List<(string Field, string Message)> errors, string field, JsonObject payload)
    {
        var value = OrderStageDataPayloadRules.GetOptionalString(payload, field);
        if (string.IsNullOrWhiteSpace(value))
            return;

        if (!string.Equals(value, "Tak", StringComparison.OrdinalIgnoreCase)
            && !string.Equals(value, "Nie", StringComparison.OrdinalIgnoreCase)
            && !string.Equals(value, "true", StringComparison.OrdinalIgnoreCase)
            && !string.Equals(value, "false", StringComparison.OrdinalIgnoreCase))
        {
            errors.Add((field, "Invalid value."));
        }
    }

    private static void AddWarehouseRequestedObjects(List<(string Field, string Message)> errors, JsonObject payload)
    {
        if (!OrderStageDataPayloadRules.ReadPayloadBool(payload, "warehouseTransportRequired"))
            return;

        var normalization = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeRequestedObjects(
            OrderStageDataPayloadRules.GetWarehouseRequestedObjectInputs(payload, "warehouseRequestedObjects"));
        foreach (var error in normalization.Errors)
            errors.Add((error.Field, error.Message));
    }
}
