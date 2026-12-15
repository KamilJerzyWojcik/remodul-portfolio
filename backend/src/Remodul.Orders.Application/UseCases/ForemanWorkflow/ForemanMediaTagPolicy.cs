using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

internal static class ForemanMediaTagPolicy
{
    public static bool TryNormalize(
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        out ForemanMediaTags tags,
        out OrdersUseCaseResult? validation)
    {
        var normalizedTagKind = NormalizeTagKind(tagKind);
        var normalizedTagValue = NormalizeTagValue(tagValue);
        validation = ValidatePhotoTag(normalizedTagKind, normalizedTagValue);
        if (validation is not null)
        {
            tags = ForemanMediaTags.Empty;
            return false;
        }

        var normalizedAdditionalTags = NormalizeAdditionalTags(additionalTags);
        validation = ValidateAdditionalTags(normalizedTagKind, normalizedTagValue, normalizedAdditionalTags);
        if (validation is not null)
        {
            tags = ForemanMediaTags.Empty;
            return false;
        }

        tags = new ForemanMediaTags(normalizedTagKind, normalizedTagValue, normalizedAdditionalTags);
        return true;
    }

    private static string? NormalizeTagKind(string? tagKind)
        => string.IsNullOrWhiteSpace(tagKind) ? null : tagKind.Trim().ToLowerInvariant();

    private static string? NormalizeTagValue(string? tagValue)
        => string.IsNullOrWhiteSpace(tagValue) ? null : tagValue.Trim();

    private static List<ForemanPhotoTagDto> NormalizeAdditionalTags(IReadOnlyList<ForemanPhotoTagDto> additionalTags)
        => additionalTags
            .Where(tag => !string.IsNullOrWhiteSpace(tag.Kind) && !string.IsNullOrWhiteSpace(tag.Value))
            .Select(tag => new ForemanPhotoTagDto(NormalizeTagKind(tag.Kind) ?? string.Empty, NormalizeTagValue(tag.Value) ?? string.Empty))
            .Where(tag => !string.IsNullOrWhiteSpace(tag.Kind) && !string.IsNullOrWhiteSpace(tag.Value))
            .ToList();

    private static OrdersUseCaseResult? ValidatePhotoTag(string? tagKind, string? tagValue)
    {
        if (tagKind is null && tagValue is null)
            return null;

        if (tagKind is null)
            return Validation("tagKind", "Required when tagValue is provided.");

        if (!ForemanWorkflowVocabularyWireMapper.TryParsePhotoTagKind(tagKind, out _))
            return Validation("tagKind", "Supported: preset, custom.");

        if (tagValue is null)
            return Validation("tagValue", "Required when tagKind is provided.");

        return null;
    }

    private static OrdersUseCaseResult? ValidateAdditionalTags(
        string? primaryTagKind,
        string? primaryTagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags)
    {
        if (additionalTags.Count == 0)
            return null;

        var normalized = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (!string.IsNullOrWhiteSpace(primaryTagKind) && !string.IsNullOrWhiteSpace(primaryTagValue))
            normalized.Add($"{primaryTagKind}:{primaryTagValue}");

        foreach (var tag in additionalTags)
        {
            var validation = ValidatePhotoTag(tag.Kind, tag.Value);
            if (validation is not null)
                return validation;

            if (!normalized.Add($"{tag.Kind}:{tag.Value}"))
                return Validation("additionalTags", "Additional tags must be unique and different from primary tag.");
        }

        return null;
    }

    private static OrdersUseCaseResult Validation(string field, string message)
        => new OrdersUseCaseResult.Validation(new
        {
            code = "VALIDATION_REQUIRED_FIELD",
            fieldErrors = new[] { new { field, message } },
        });
}

internal sealed record ForemanMediaTags(
    string? TagKind,
    string? TagValue,
    IReadOnlyList<ForemanPhotoTagDto> AdditionalTags)
{
    public static ForemanMediaTags Empty { get; } = new(null, null, []);
}
