using System.Text.Json.Nodes;

namespace Remodul.Api.UnitTests;

public sealed class OrdersV2WorkflowRulesTests
{
    [Theory]
    [InlineData("Inicjalizacja", "Inicjalizacja")]
    [InlineData("ZbieranieInformacji", "ZbieranieInformacji")]
    [InlineData("WRealizacji", "WRealizacji")]
    [InlineData("WystawianieFaktury", "WystawianieFaktury")]
    [InlineData("Unsupported", null)]
    public void Normalize_form_stage_returns_expected_values(string input, string? expected)
    {
        var actual = OrdersV2WorkflowRules.NormalizeFormStage(input);

        Assert.Equal(expected, actual);
    }

    [Theory]
    [InlineData("Specjalista", "SubmitMinimumData", true)]
    [InlineData("Specjalista", "StartExecution", false)]
    [InlineData("Koordynator", "StartExecution", true)]
    [InlineData("Podwykonawca", "StartExecution", true)]
    [InlineData("Koordynator", "ApplyPenalty72h", true)]
    [InlineData("Pracownik", "CancelOrder", false)]
    public void Transition_permission_matrix_is_preserved(string role, string action, bool expected)
    {
        var actual = OrdersV2WorkflowRules.HasTransitionPermission(role, action);

        Assert.Equal(expected, actual);
    }

    [Theory]
    [InlineData("Draft", "SubmitMinimumData", true)]
    [InlineData("DoUzupelnienia", "CompleteTechnicalDataBefore72h", true)]
    [InlineData("Gotowe72h", "StartExecution", true)]
    [InlineData("WRealizacji", "MarkExecutionDone", true)]
    [InlineData("Zamkniete", "CancelOrder", false)]
    public void Transition_state_matrix_is_preserved(string status, string action, bool expected)
    {
        var actual = OrdersV2WorkflowRules.CanTransition(status, action);

        Assert.Equal(expected, actual);
    }

    [Theory]
    [InlineData("DoUzupelnienia", "Inicjalizacja", 4)]
    [InlineData("DoUzupelnienia", "ZbieranieInformacji", 0)]
    [InlineData("Draft", "Inicjalizacja", 0)]
    public void Missing_fields_count_rule_is_preserved(string status, string formStage, int expected)
    {
        var actual = OrdersV2WorkflowRules.GetMissingFieldsCount(status, formStage);

        Assert.Equal(expected, actual);
    }

    [Theory]
    [InlineData("Specjalista", "Draft", null, true)]
    [InlineData("Koordynator", "WRealizacji", null, true)]
    [InlineData("Podwykonawca", "Gotowe72h", "Pending", true)]
    [InlineData("Podwykonawca", "Gotowe72h", "Completed", false)]
    [InlineData("Unknown", "Draft", null, false)]
    public void Requires_action_rule_is_preserved(string role, string status, string? crewStatus, bool expected)
    {
        var actual = OrdersV2WorkflowRules.ComputeRequiresAction(role, status, crewStatus);

        Assert.Equal(expected, actual);
    }

    [Theory]
    [InlineData("WRealizacji", false, false, false, "W_REALIZACJI")]
    [InlineData("WRealizacji", true, false, false, "OCZEKUJE_AKCEPTACJI_PARTNERA")]
    [InlineData("WRealizacji", false, true, false, "WSTRZYMANE")]
    [InlineData("WRealizacji", false, false, true, "OCZEKUJE_DECYZJI_KOORDYNATORA")]
    [InlineData("FakturaWystawiona", true, true, true, "ZAMKNIETA")]
    public void Foreman_workflow_status_respects_waiting_and_issue_flags(
        string businessStatus,
        bool afterSubmitPending,
        bool towarIssueReported,
        bool scopeIssueAwaitingDecision,
        string expected)
    {
        var actual = OrdersV2WorkflowRules.ComputeForemanWorkflowStatus(
            businessStatus,
            afterSubmitPending,
            towarIssueReported,
            scopeIssueAwaitingDecision);

        Assert.Equal(expected, actual);
    }
}
