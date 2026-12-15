namespace Remodul.Orders.Application.Workflow;

public static class CoordinatorStage2ProgressCalculator
{
    public static CoordinatorStage2Progress Compute(
        bool specialistDataComplete,
        bool warehouseObjectsRequired,
        bool warehouseObjectsSatisfied,
        bool delegationActive,
        bool coordinatorInputsSatisfied,
        bool subcontractorCrewSatisfied)
    {
        var normalizedWarehouseObjectsSatisfied = !warehouseObjectsRequired || warehouseObjectsSatisfied;
        var normalizedSubcontractorCrewSatisfied = !delegationActive || subcontractorCrewSatisfied;

        if (!specialistDataComplete)
        {
            return new CoordinatorStage2Progress(
                State: CoordinatorStage2State.WaitingForSpecialistData,
                WarehouseObjectsRequired: warehouseObjectsRequired,
                WarehouseObjectsSatisfied: normalizedWarehouseObjectsSatisfied,
                CoordinatorInputsSatisfied: coordinatorInputsSatisfied,
                SubcontractorCrewSatisfied: normalizedSubcontractorCrewSatisfied,
                Complete: false);
        }

        if (!normalizedWarehouseObjectsSatisfied)
        {
            return new CoordinatorStage2Progress(
                State: CoordinatorStage2State.AwaitingWarehouseObjects,
                WarehouseObjectsRequired: warehouseObjectsRequired,
                WarehouseObjectsSatisfied: false,
                CoordinatorInputsSatisfied: coordinatorInputsSatisfied,
                SubcontractorCrewSatisfied: normalizedSubcontractorCrewSatisfied,
                Complete: false);
        }

        if (!coordinatorInputsSatisfied)
        {
            return new CoordinatorStage2Progress(
                State: CoordinatorStage2State.AwaitingEstimateAndCrew,
                WarehouseObjectsRequired: warehouseObjectsRequired,
                WarehouseObjectsSatisfied: normalizedWarehouseObjectsSatisfied,
                CoordinatorInputsSatisfied: false,
                SubcontractorCrewSatisfied: normalizedSubcontractorCrewSatisfied,
                Complete: false);
        }

        if (delegationActive && !normalizedSubcontractorCrewSatisfied)
        {
            return new CoordinatorStage2Progress(
                State: CoordinatorStage2State.AwaitingSubcontractorCrew,
                WarehouseObjectsRequired: warehouseObjectsRequired,
                WarehouseObjectsSatisfied: normalizedWarehouseObjectsSatisfied,
                CoordinatorInputsSatisfied: true,
                SubcontractorCrewSatisfied: false,
                Complete: false);
        }

        return new CoordinatorStage2Progress(
            State: CoordinatorStage2State.ReadyForExecution,
            WarehouseObjectsRequired: warehouseObjectsRequired,
            WarehouseObjectsSatisfied: normalizedWarehouseObjectsSatisfied,
            CoordinatorInputsSatisfied: coordinatorInputsSatisfied,
            SubcontractorCrewSatisfied: normalizedSubcontractorCrewSatisfied,
            Complete: true);
    }
}
