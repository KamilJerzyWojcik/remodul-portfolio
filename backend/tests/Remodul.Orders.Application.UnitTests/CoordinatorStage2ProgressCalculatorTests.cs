using Remodul.Orders.Application.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class CoordinatorStage2ProgressCalculatorTests
{
    [Fact]
    public void Compute_returns_waiting_for_specialist_data_when_specialist_stage_is_incomplete()
    {
        var result = CoordinatorStage2ProgressCalculator.Compute(
            specialistDataComplete: false,
            warehouseObjectsRequired: false,
            warehouseObjectsSatisfied: true,
            delegationActive: false,
            coordinatorInputsSatisfied: false,
            subcontractorCrewSatisfied: false);

        Assert.Equal(CoordinatorStage2State.WaitingForSpecialistData, result.State);
        Assert.False(result.Complete);
    }

    [Fact]
    public void Compute_returns_awaiting_warehouse_objects_when_transport_is_required_and_list_is_empty()
    {
        var result = CoordinatorStage2ProgressCalculator.Compute(
            specialistDataComplete: true,
            warehouseObjectsRequired: true,
            warehouseObjectsSatisfied: false,
            delegationActive: false,
            coordinatorInputsSatisfied: false,
            subcontractorCrewSatisfied: false);

        Assert.Equal(CoordinatorStage2State.AwaitingWarehouseObjects, result.State);
        Assert.False(result.Complete);
    }

    [Fact]
    public void Compute_returns_awaiting_estimate_and_crew_for_own_crew_when_inputs_are_incomplete()
    {
        var result = CoordinatorStage2ProgressCalculator.Compute(
            specialistDataComplete: true,
            warehouseObjectsRequired: false,
            warehouseObjectsSatisfied: true,
            delegationActive: false,
            coordinatorInputsSatisfied: false,
            subcontractorCrewSatisfied: false);

        Assert.Equal(CoordinatorStage2State.AwaitingEstimateAndCrew, result.State);
        Assert.False(result.Complete);
    }

    [Fact]
    public void Compute_returns_awaiting_subcontractor_crew_when_delegation_is_ready_but_crew_is_not_completed()
    {
        var result = CoordinatorStage2ProgressCalculator.Compute(
            specialistDataComplete: true,
            warehouseObjectsRequired: false,
            warehouseObjectsSatisfied: true,
            delegationActive: true,
            coordinatorInputsSatisfied: true,
            subcontractorCrewSatisfied: false);

        Assert.Equal(CoordinatorStage2State.AwaitingSubcontractorCrew, result.State);
        Assert.False(result.Complete);
    }

    [Fact]
    public void Compute_returns_ready_for_execution_when_all_stage2_requirements_are_satisfied()
    {
        var result = CoordinatorStage2ProgressCalculator.Compute(
            specialistDataComplete: true,
            warehouseObjectsRequired: true,
            warehouseObjectsSatisfied: true,
            delegationActive: false,
            coordinatorInputsSatisfied: true,
            subcontractorCrewSatisfied: true);

        Assert.Equal(CoordinatorStage2State.ReadyForExecution, result.State);
        Assert.True(result.Complete);
    }
}
