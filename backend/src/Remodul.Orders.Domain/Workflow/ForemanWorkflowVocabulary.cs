namespace Remodul.Orders.Domain.Workflow;

public enum ForemanMediaContext
{
    Before,
    During,
    DuringCro,
    After,
    IssueTowar,
    IssueScope,
}

public enum ForemanShotKey
{
    Front,
    Left,
    Right,
    Back,
    Nameplate,
    ScaleWithCylinder,
}

public enum ForemanDecision
{
    Approved,
    Rejected,
}

public enum ForemanScopeIssueType
{
    Expand,
    Reduce,
}

public enum ForemanCroGasMode
{
    Measured,
    DeferredToCoordinator,
}

public enum ForemanArchiveReason
{
    Deleted,
    Replaced,
}

public enum ForemanPhotoTagKind
{
    Preset,
    Custom,
}

public enum ForemanDuringPhotoKind
{
    Required,
    Extra,
}

public enum ForemanMobileSyncMutationType
{
    Photo,
    Workflow,
    Issue,
}

public enum ForemanMobileSyncWorkflowOperation
{
    DuringObjectUpsert,
    CroGasUpsert,
    CroGasClear,
    BeforeSubmitted,
    DuringCompleted,
    AfterSubmitted,
    IssueTowarReported,
    IssueScopeReported,
}
