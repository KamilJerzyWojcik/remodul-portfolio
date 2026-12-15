using System.Net.Mail;
using System.Text.RegularExpressions;

namespace Remodul.SharedKernel.Validation;

public static partial class CommonInputValidation
{
    public const int CompanyNameMaxLength = 200;
    public const int LoginMaxLength = 100;
    public const int PasswordMaxLength = 200;
    public const int BuildingTitleMaxLength = 300;
    public const int BuildingAddressMaxLength = 300;
    public const int BuildingCityMaxLength = 150;
    public const int BuildingInternalNumberMaxLength = 100;
    public const int PersonNameMaxLength = 120;
    public const int PhoneMaxLength = 64;
    public const int EmailMaxLength = 200;
    public const int OrderTypeMaxLength = 64;
    public const int OrderLocationMaxLength = 300;
    public const int OrderSapNumberMaxLength = 100;
    public const int OrderExceptionJustificationMaxLength = 2000;
    public const int ManagedDisplayNameMaxLength = 120;
    public const int PasswordMinLength = 8;

    public static string Normalize(string? value)
        => value?.Trim() ?? string.Empty;

    public static void AddRequired(List<(string Field, string Message)> errors, string field, string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            errors.Add((field, "Required."));
    }

    public static void AddRequiredText(List<(string Field, string Message)> errors, string field, string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors.Add((field, "Required."));
            return;
        }

        if (Normalize(value).Length > maxLength)
            errors.Add((field, $"Maximum length is {maxLength}."));
    }

    public static void AddLogin(List<(string Field, string Message)> errors, string field, string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors.Add((field, "Required."));
            return;
        }

        var normalized = Normalize(value);
        if (normalized.Length > LoginMaxLength)
            errors.Add((field, $"Maximum length is {LoginMaxLength}."));

        if (!LoginPattern().IsMatch(normalized))
            errors.Add((field, "Invalid format."));
    }

    public static void AddPhone(List<(string Field, string Message)> errors, string field, string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors.Add((field, "Required."));
            return;
        }

        var normalized = Normalize(value);
        if (normalized.Length > PhoneMaxLength)
            errors.Add((field, $"Maximum length is {PhoneMaxLength}."));

        if (!PhonePattern().IsMatch(normalized))
            errors.Add((field, "Invalid format."));
    }

    public static void AddEmail(List<(string Field, string Message)> errors, string field, string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors.Add((field, "Required."));
            return;
        }

        var normalized = Normalize(value);
        if (normalized.Length > EmailMaxLength)
            errors.Add((field, $"Maximum length is {EmailMaxLength}."));

        try
        {
            var address = new MailAddress(normalized);
            if (!string.Equals(address.Address, normalized, StringComparison.OrdinalIgnoreCase))
                errors.Add((field, "Invalid format."));
        }
        catch
        {
            errors.Add((field, "Invalid format."));
        }
    }

    public static void AddPassword(List<(string Field, string Message)> errors, string field, string? value, bool required)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            if (required)
                errors.Add((field, "Required."));
            return;
        }

        var normalized = Normalize(value);
        if (normalized.Length > PasswordMaxLength)
            errors.Add((field, $"Maximum length is {PasswordMaxLength}."));

        if (normalized.Length < PasswordMinLength)
            errors.Add((field, $"Minimum length is {PasswordMinLength}."));

        if (!normalized.Any(char.IsLetter) || !normalized.Any(char.IsDigit))
            errors.Add((field, "Must contain at least one letter and one digit."));
    }

    [GeneratedRegex("^[A-Za-z0-9](?:[A-Za-z0-9._@+-]{0,98}[A-Za-z0-9])?$", RegexOptions.CultureInvariant)]
    private static partial Regex LoginPattern();

    [GeneratedRegex(@"^\+?[0-9][0-9\s().-]{1,63}$", RegexOptions.CultureInvariant)]
    private static partial Regex PhonePattern();
}
