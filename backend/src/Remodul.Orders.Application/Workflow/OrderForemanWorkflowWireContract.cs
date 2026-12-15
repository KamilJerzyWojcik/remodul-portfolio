namespace Remodul.Orders.Application.Workflow;

public static class OrderForemanWorkflowWireContract
{
    public static class Steps
    {
        public const string Before = "before";
        public const string During = "during";
        public const string After = "after";
        public const string Done = "done";
    }

    public static class States
    {
        public const string Done = "done";
        public const string InProgress = "in_progress";
        public const string NotStarted = "not_started";
        public const string Submitted = "submitted";
        public const string Confirmed = "confirmed";
        public const string Pending = "pending";
    }

    public static class VisibleStatuses
    {
        public const string ReadyToStart = "GOTOWA_DO_STARTU";
        public const string WaitingForScopeDecision = "OCZEKUJE_DECYZJI_KOORDYNATORA";
        public const string Paused = "WSTRZYMANE";
        public const string WaitingForCoordinatorApproval = "OCZEKUJE_AKCEPTACJI_KOORDYNATORA";
        public const string InProgress = "W_REALIZACJI";
        public const string Closed = "ZAMKNIETA";
    }

    public static class RootActions
    {
        public const string ReturnToList = "return_to_list";
        public const string OpenBefore = "open_before";
        public const string ContinueDuring = "continue_during";
        public const string OpenAfter = "open_after";
        public const string FinalizeAfter = "finalize_after";
        public const string ConfirmBefore = "confirm_before";
        public const string ConfirmAfter = "confirm_after";
        public const string ApproveBefore = "approve_before";
        public const string RejectBefore = "reject_before";
        public const string ApproveAfter = "approve_after";
        public const string RejectAfter = "reject_after";
    }

    public static class StepActions
    {
        public const string Open = "open";
        public const string Confirm = "confirm";
        public const string Complete = "complete";
        public const string Reject = "reject";
        public const string Finalize = "finalize";
    }
}
