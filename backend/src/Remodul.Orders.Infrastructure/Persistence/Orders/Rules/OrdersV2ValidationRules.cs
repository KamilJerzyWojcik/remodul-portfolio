using Remodul.SharedKernel.Validation;

internal static class OrdersV2ValidationRules
{
    internal static List<(string Field, string Message)> ValidateSubcontractorRequest(
        string? firstName,
        string? lastName,
        string? phone,
        string? email,
        string? password = null,
        bool passwordRequired = false)
    {
        var errors = new List<(string Field, string Message)>();
        CommonInputValidation.AddRequiredText(errors, "firstName", firstName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddRequiredText(errors, "lastName", lastName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddPhone(errors, "phone", phone);
        CommonInputValidation.AddEmail(errors, "email", email);
        CommonInputValidation.AddPassword(errors, "password", password, passwordRequired);
        return errors;
    }

    internal static List<(string Field, string Message)> ValidateWorkerRequest(
        string? firstName,
        string? lastName,
        string? phone,
        string? email)
    {
        var errors = new List<(string Field, string Message)>();
        CommonInputValidation.AddRequiredText(errors, "firstName", firstName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddRequiredText(errors, "lastName", lastName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddPhone(errors, "phone", phone);
        CommonInputValidation.AddEmail(errors, "email", email);
        return errors;
    }

    internal static List<(string Field, string Message)> ValidatePartnerRequest(
        string? firstName,
        string? lastName,
        string? phone,
        string? email,
        string? password,
        bool passwordRequired)
    {
        var errors = new List<(string Field, string Message)>();
        CommonInputValidation.AddRequiredText(errors, "firstName", firstName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddRequiredText(errors, "lastName", lastName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddPhone(errors, "phone", phone);
        CommonInputValidation.AddEmail(errors, "email", email);
        CommonInputValidation.AddPassword(errors, "password", password, passwordRequired);
        return errors;
    }

    internal static List<(string Field, string Message)> ValidateManagedUserRequest(
        string? firstName,
        string? lastName,
        string? phone,
        string? email,
        string? password = null,
        bool passwordRequired = false)
    {
        var errors = new List<(string Field, string Message)>();
        CommonInputValidation.AddRequiredText(errors, "firstName", firstName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddRequiredText(errors, "lastName", lastName, CommonInputValidation.PersonNameMaxLength);
        CommonInputValidation.AddPhone(errors, "phone", phone);
        CommonInputValidation.AddEmail(errors, "email", email);
        CommonInputValidation.AddPassword(errors, "password", password, passwordRequired);
        return errors;
    }

    internal static List<(string Field, string Message)> ValidateCreateOrderRequest(
        string? orderType,
        Guid executorCompanyId,
        Guid partnerId,
        string? location,
        string? sapNumber,
        string? executionDate,
        bool? exceptionMode,
        string? exceptionJustification)
    {
        var errors = new List<(string Field, string Message)>();
        CommonInputValidation.AddRequiredText(errors, "orderType", orderType, CommonInputValidation.OrderTypeMaxLength);
        CommonInputValidation.AddRequiredText(errors, "location", location, CommonInputValidation.OrderLocationMaxLength);
        CommonInputValidation.AddRequiredText(errors, "sapNumber", sapNumber, CommonInputValidation.OrderSapNumberMaxLength);
        CommonInputValidation.AddRequired(errors, "executionDate", executionDate);

        if (executorCompanyId == Guid.Empty)
            errors.Add(("executorCompanyId", "Required."));
        if (partnerId == Guid.Empty)
            errors.Add(("partnerId", "Required."));

        var normalizedOrderType = CommonInputValidation.Normalize(orderType);
        if (!string.IsNullOrWhiteSpace(normalizedOrderType)
            && !string.Equals(normalizedOrderType, "Demontaz", StringComparison.OrdinalIgnoreCase))
        {
            errors.Add(("orderType", "Invalid value."));
        }

        if (!string.IsNullOrWhiteSpace(exceptionJustification)
            && CommonInputValidation.Normalize(exceptionJustification).Length > CommonInputValidation.OrderExceptionJustificationMaxLength)
        {
            errors.Add(("exceptionJustification", $"Maximum length is {CommonInputValidation.OrderExceptionJustificationMaxLength}."));
        }

        if (exceptionMode == true && string.IsNullOrWhiteSpace(exceptionJustification))
            errors.Add(("exceptionJustification", "Required."));

        if (!DateOnly.TryParseExact(
                executionDate,
                "yyyy-MM-dd",
                null,
                System.Globalization.DateTimeStyles.None,
                out _))
        {
            errors.Add(("executionDate", "Expected format: yyyy-MM-dd."));
        }

        return errors;
    }
}
