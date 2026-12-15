using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Coordinator_board_returns_unassigned_and_foreman_lanes()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 0);
        await SetClock("2026-03-09");

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createAssignedOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Brygadzisty 4",
            sapNumber = "SAP-BOARD-1",
            executionDate = "2026-03-09",
        });
        Assert.Equal(HttpStatusCode.Created, createAssignedOrder.StatusCode);
        var assignedOrder = await createAssignedOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(assignedOrder);
        var submitAssignedOrder = await specialistClient.PostAsync($"/api/orders-v2/orders/{assignedOrder.OrderId}/transitions/SubmitMinimumData", null);
        Assert.Equal(HttpStatusCode.OK, submitAssignedOrder.StatusCode);
        var completeAssignedTechnical = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{assignedOrder.OrderId}/stages/ZbieranieInformacji",
            new
            {
                activityDescription = "Likwidacja",
                keysLocation = "Portiernia",
                oldTechnologyPdf = "https://example.test/old.pdf",
                newTechnologyPdf = "https://example.test/new.pdf",
                workGuidelines = "Maska",
                copperInstallationScope = "Zakres",
                aggregatesLocation = "Dach",
                crewWorkLimitations = "08:00-16:00",
                itemsToTake = "Rury",
                itemsToWarehouse = "Agregat",
                additionalInformation = "Info",
            });
        Assert.Equal(HttpStatusCode.OK, completeAssignedTechnical.StatusCode);
        var markAssignedTechnicalReady = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{assignedOrder.OrderId}/transitions/CompleteTechnicalDataBefore72h",
            null);
        Assert.Equal(HttpStatusCode.OK, markAssignedTechnicalReady.StatusCode);

        var createWorker = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Brygadzista",
            phone = "+48 600 111 222",
            email = $"planner_foreman_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorker.StatusCode);
        var worker = await createWorker.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(worker);

        var saveCrew = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{assignedOrder.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "4100",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, saveCrew.StatusCode);

        var createDelegatedOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Lodz, ul. Delegowana 8",
            sapNumber = "SAP-BOARD-2",
            executionDate = "2026-03-10",
        });
        Assert.Equal(HttpStatusCode.Created, createDelegatedOrder.StatusCode);
        var delegatedOrder = await createDelegatedOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(delegatedOrder);
        var submitDelegatedOrder = await specialistClient.PostAsync($"/api/orders-v2/orders/{delegatedOrder.OrderId}/transitions/SubmitMinimumData", null);
        Assert.Equal(HttpStatusCode.OK, submitDelegatedOrder.StatusCode);
        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{delegatedOrder.OrderId}/subcontractor-assignment",
            new { subcontractorId = seeded.SubcontractorId });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var response = await coordinatorClient.GetAsync("/api/orders-v2/planning/coordinator-board?from=2026-03-09&days=14");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var rows = await response.Content.ReadFromJsonAsync<List<OrderV2CoordinatorPlannerItemResponse>>();
        Assert.NotNull(rows);

        var foremanLane = Assert.Single(rows.Where(x => x.OrderId == assignedOrder.OrderId));
        Assert.Equal("foreman", foremanLane.LaneKind);
        Assert.Equal("Jan Brygadzista", foremanLane.LanePrimaryLabel);
        Assert.Equal("Wlasna ekipa", foremanLane.LaneSecondaryLabel);
        Assert.True(foremanLane.IsToday);

        var delegatedLane = Assert.Single(rows.Where(x => x.OrderId == delegatedOrder.OrderId));
        Assert.Equal("unassigned", delegatedLane.LaneKind);
        Assert.Equal("Nieprzypisane", delegatedLane.LanePrimaryLabel);
        Assert.Equal("Podwykonawca Piotr", delegatedLane.LaneSecondaryLabel);
        Assert.Equal("MissingDetails", delegatedLane.PlannerBadge);
    }

    private sealed record OrderV2CoordinatorPlannerItemResponse(
        Guid OrderId,
        string OrderNumber,
        string ExecutionDate,
        string LocationLabel,
        string? TimeWindowLabel,
        string PlannerBadge,
        string PlannerHint,
        bool IsToday,
        string LaneKind,
        string LaneId,
        string LanePrimaryLabel,
        string LaneSecondaryLabel,
        string? ForemanLabel,
        string? SubcontractorLabel,
        bool SubcontractorAssigned,
        string? CrewStatus);
}
