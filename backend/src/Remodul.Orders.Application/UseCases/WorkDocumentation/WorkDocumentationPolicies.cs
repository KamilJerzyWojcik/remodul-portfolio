using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.WorkDocumentation;

public sealed record WorkDocumentationDecision(
    bool Allowed,
    string? Code = null,
    string? Field = null,
    string? Message = null)
{
    public static WorkDocumentationDecision Allow()
        => new(true);

    public static WorkDocumentationDecision Deny(string code, string? field = null, string? message = null)
        => new(false, code, field, message);
}

public sealed record WorkDocumentationGenerationInput(
    OrdersRole Role,
    bool IsSealed,
    bool CroGasRequiresCoordinatorCompletion);

public sealed record WorkDocumentationApprovalInput(
    OrdersRole Role,
    bool IsSealed,
    bool HasGeneratedPdf,
    bool GeneratedPdfIsCurrent,
    bool GeneratedPdfIsDraft,
    bool CroGasRequiresCoordinatorCompletion);

public sealed record WorkDocumentationCroGasInput(
    OrdersRole Role,
    string QuantityKg,
    bool IsSealed,
    bool Required,
    string Status);

public static class GenerateWorkDocumentationPdfUseCase
{
    public static WorkDocumentationDecision Validate(WorkDocumentationGenerationInput input)
    {
        var roleDecision = WorkDocumentationRolePolicy.RequireCoordinator(input.Role);
        if (!roleDecision.Allowed)
            return roleDecision;

        var unsealedDecision = WorkDocumentationReadinessPolicy.RequireUnsealed(input.IsSealed);
        if (!unsealedDecision.Allowed)
            return unsealedDecision;

        return input.CroGasRequiresCoordinatorCompletion
            ? WorkDocumentationDecision.Deny("VALIDATION_WORK_DOCUMENTATION_CRO_GAS_REQUIRED", "croGas", "Coordinator must complete CRO gas before generating the workDocumentation PDF.")
            : WorkDocumentationDecision.Allow();
    }
}

public static class ApproveWorkDocumentationUseCase
{
    public static WorkDocumentationDecision ValidateActor(OrdersRole role)
        => WorkDocumentationRolePolicy.RequireCoordinator(role);

    public static WorkDocumentationDecision Validate(WorkDocumentationApprovalInput input)
        => WorkDocumentationApprovalPolicy.Validate(input);
}

public static class ConfirmWorkDocumentationCroGasUseCase
{
    public static WorkDocumentationDecision ValidateActor(OrdersRole role)
        => WorkDocumentationRolePolicy.RequireCoordinator(role);

    public static WorkDocumentationDecision ValidateQuantity(string quantityKg)
        => WorkDocumentationApprovalPolicy.ValidateCroGasQuantity(quantityKg);

    public static WorkDocumentationDecision Validate(WorkDocumentationCroGasInput input)
        => WorkDocumentationApprovalPolicy.ValidateCroGas(input);
}

public static class WorkDocumentationApprovalPolicy
{
    public static WorkDocumentationDecision Validate(WorkDocumentationApprovalInput input)
    {
        var roleDecision = WorkDocumentationRolePolicy.RequireCoordinator(input.Role);
        if (!roleDecision.Allowed)
            return roleDecision;

        var unsealedDecision = WorkDocumentationReadinessPolicy.RequireUnsealed(
            input.IsSealed,
            "generatedWorkDocumentationPdf",
            "WorkDocumentation is already sealed.");
        if (!unsealedDecision.Allowed)
            return unsealedDecision;

        if (!input.HasGeneratedPdf)
            return WorkDocumentationDecision.Deny("VALIDATION_WORK_DOCUMENTATION_GENERATED_PDF_REQUIRED", "generatedWorkDocumentationPdf", "Required.");

        if (input.CroGasRequiresCoordinatorCompletion)
            return WorkDocumentationDecision.Deny("VALIDATION_WORK_DOCUMENTATION_CRO_GAS_REQUIRED", "croGas", "Coordinator must complete CRO gas before approving the workDocumentation.");

        if (!input.GeneratedPdfIsCurrent)
            return WorkDocumentationDecision.Deny("VALIDATION_WORK_DOCUMENTATION_REGENERATION_REQUIRED", "generatedWorkDocumentationPdf", "Regenerate workDocumentation PDF first.");

        return input.GeneratedPdfIsDraft
            ? WorkDocumentationDecision.Deny("VALIDATION_WORK_DOCUMENTATION_DRAFT_NOT_ALLOWED", "generatedWorkDocumentationPdf", "Draft workDocumentation cannot be approved.")
            : WorkDocumentationDecision.Allow();
    }

    public static WorkDocumentationDecision ValidateQuantity(string quantityKg)
        => string.IsNullOrWhiteSpace(quantityKg)
            ? WorkDocumentationDecision.Deny("VALIDATION_REQUIRED_FIELD", "quantityKg", "Required.")
            : WorkDocumentationDecision.Allow();

    public static WorkDocumentationDecision ValidateCroGasQuantity(string quantityKg)
        => ValidateQuantity(quantityKg);

    public static WorkDocumentationDecision ValidateCroGas(WorkDocumentationCroGasInput input)
    {
        var roleDecision = WorkDocumentationRolePolicy.RequireCoordinator(input.Role);
        if (!roleDecision.Allowed)
            return roleDecision;

        var quantityDecision = ValidateCroGasQuantity(input.QuantityKg);
        if (!quantityDecision.Allowed)
            return quantityDecision;

        var unsealedDecision = WorkDocumentationReadinessPolicy.RequireUnsealed(
            input.IsSealed,
            "quantityKg",
            "WorkDocumentation is already sealed.");
        if (!unsealedDecision.Allowed)
            return unsealedDecision;

        if (!input.Required)
            return WorkDocumentationDecision.Deny("VALIDATION_CRO_GAS_NOT_REQUIRED", "quantityKg", "CRO gas is not required for this order.");

        return input.Status is "deferred_to_coordinator" or "confirmed_by_coordinator"
            ? WorkDocumentationDecision.Allow()
            : WorkDocumentationDecision.Deny("VALIDATION_CRO_GAS_CONFIRMATION_NOT_ALLOWED", "quantityKg", "Coordinator confirmation is allowed only for deferred CRO gas.");
    }
}

public static class WorkDocumentationReadinessPolicy
{
    public static WorkDocumentationDecision RequireUnsealed(
        bool isSealed,
        string? field = null,
        string? message = null)
        => isSealed
            ? WorkDocumentationDecision.Deny("VALIDATION_WORK_DOCUMENTATION_ALREADY_SEALED", field, message)
            : WorkDocumentationDecision.Allow();

    public static WorkDocumentationDecision RequireRuntimeStage(string stage)
        => IsRuntimeStage(stage)
            ? WorkDocumentationDecision.Allow()
            : WorkDocumentationDecision.Deny("VALIDATION_TRANSITION_NOT_ALLOWED");

    internal static bool IsRuntimeStage(string stage)
        => stage is "WRealizacji" or "WystawianieFaktury";
}

public static class WorkDocumentationRolePolicy
{
    public static WorkDocumentationDecision RequireCoordinator(OrdersRole role)
        => role == OrdersRole.Koordynator
            ? WorkDocumentationDecision.Allow()
            : WorkDocumentationDecision.Deny("PERMISSION_DENIED");

    public static WorkDocumentationDecision RequirePartner(OrdersRole role)
        => role == OrdersRole.Partner
            ? WorkDocumentationDecision.Allow()
            : WorkDocumentationDecision.Deny("PERMISSION_DENIED");
}
