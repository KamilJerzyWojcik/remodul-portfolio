namespace Remodul.Orders.Application.Workflow;

public enum CoordinatorStage2State
{
    WaitingForSpecialistData = 0,
    AwaitingWarehouseObjects = 1,
    AwaitingEstimateAndCrew = 2,
    AwaitingSubcontractorCrew = 3,
    ReadyForExecution = 4,
}

public sealed record CoordinatorStage2Progress(
    CoordinatorStage2State State,
    bool WarehouseObjectsRequired,
    bool WarehouseObjectsSatisfied,
    bool CoordinatorInputsSatisfied,
    bool SubcontractorCrewSatisfied,
    bool Complete);
