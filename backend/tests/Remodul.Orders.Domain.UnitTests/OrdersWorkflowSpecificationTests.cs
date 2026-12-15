using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class OrdersWorkflowSpecificationTests
{
    public static TheoryData<string, string?> NormalizeFormStageCases =>
        new()
        {
            { "Inicjalizacja", "Inicjalizacja" },
            { "ZbieranieInformacji", "ZbieranieInformacji" },
            { "WRealizacji", "WRealizacji" },
            { "WystawianieFaktury", "WystawianieFaktury" },
            { "Unsupported", null },
        };

    public static TheoryData<string, string, bool> TransitionPermissionCases =>
        new()
        {
            { "Specjalista", "SubmitMinimumData", true },
            { "Specjalista", "StartExecution", false },
            { "Koordynator", "StartExecution", true },
            { "Podwykonawca", "StartExecution", true },
            { "Koordynator", "ApplyPenalty72h", true },
            { "Pracownik", "CancelOrder", false },
        };

    public static TheoryData<string, string, bool> CanTransitionCases =>
        new()
        {
            { "Draft", "SubmitMinimumData", true },
            { "DoUzupelnienia", "CompleteTechnicalDataBefore72h", true },
            { "Gotowe72h", "StartExecution", true },
            { "WRealizacji", "MarkExecutionDone", true },
            { "Zamkniete", "CancelOrder", false },
        };

    public static TheoryData<string, string, int> MissingFieldsCountCases =>
        new()
        {
            { "DoUzupelnienia", "Inicjalizacja", 4 },
            { "DoUzupelnienia", "ZbieranieInformacji", 0 },
            { "Draft", "Inicjalizacja", 0 },
        };

    public static TheoryData<string, string, string?, bool> RequiresActionCases =>
        new()
        {
            { "Specjalista", "Draft", null, true },
            { "Koordynator", "WRealizacji", null, true },
            { "Podwykonawca", "Gotowe72h", "Pending", true },
            { "Podwykonawca", "Gotowe72h", "Completed", false },
            { "Unknown", "Draft", null, false },
        };

    [Theory]
    [MemberData(nameof(NormalizeFormStageCases))]
    public void Normalize_form_stage_specification_is_preserved(string input, string? expected)
        => Assert.Equal(expected, OrdersWorkflowRules.NormalizeFormStage(input));

    [Theory]
    [MemberData(nameof(TransitionPermissionCases))]
    public void Transition_permission_specification_is_preserved(string role, string action, bool expected)
        => Assert.Equal(expected, OrdersWorkflowRules.HasTransitionPermission(role, action));

    [Theory]
    [MemberData(nameof(CanTransitionCases))]
    public void Transition_state_specification_is_preserved(string status, string action, bool expected)
        => Assert.Equal(expected, OrdersWorkflowRules.CanTransition(status, action));

    [Theory]
    [MemberData(nameof(MissingFieldsCountCases))]
    public void Missing_fields_specification_is_preserved(string businessStatus, string formStage, int expected)
        => Assert.Equal(expected, OrdersWorkflowRules.GetMissingFieldsCount(businessStatus, formStage));

    [Theory]
    [MemberData(nameof(RequiresActionCases))]
    public void Requires_action_specification_is_preserved(string role, string businessStatus, string? crewStatus, bool expected)
        => Assert.Equal(expected, OrdersWorkflowRules.ComputeRequiresAction(role, businessStatus, crewStatus));
}
