using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Collaboration.Infrastructure;
using Remodul.Iam.Infrastructure;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Collaboration.Domain;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Api.IntegrationTests;


public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Specialist_order_scope_is_per_creator_with_legacy_null_visible_and_coordinators_unrestricted()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var secondSpecialistLogin = $"specialist_peer_{Guid.NewGuid():N}";
        var secondCoordinatorLogin = $"coordinator_peer_{Guid.NewGuid():N}";
        var secondSpecialistSeed = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new
                {
                    companyName = "Klient Tenant",
                    login = secondSpecialistLogin,
                    password = "HASLO-PEER",
                    role = "Client",
                    status = "Active",
                },
                new
                {
                    companyName = "Wykonawca Tenant",
                    login = secondCoordinatorLogin,
                    password = "HASLO-COORD-PEER",
                    role = "Contractor",
                    status = "Active",
                },
            },
            ordersV2Profiles = new object[]
            {
                new { login = secondSpecialistLogin, ordersRole = "Specjalista", tenantLogin = seeded.ClientOwnerLogin },
                new { login = secondCoordinatorLogin, ordersRole = "Koordynator", tenantLogin = seeded.ContractorOwnerLogin },
            },
        });
        secondSpecialistSeed.EnsureSuccessStatusCode();

        using var firstSpecialistClient = CreateAuthedClient(await Login(seeded.SpecialistLogin, "HASLO2"));
        using var secondSpecialistClient = CreateAuthedClient(await Login(secondSpecialistLogin, "HASLO-PEER"));
        using var firstCoordinatorClient = CreateAuthedClient(await Login(seeded.CoordinatorLogin, "HASLO4"));
        using var secondCoordinatorClient = CreateAuthedClient(await Login(secondCoordinatorLogin, "HASLO-COORD-PEER"));

        var firstCreate = await firstSpecialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Wspolna 1",
            sapNumber = "SAP-SHARED-SPECIALIST-01",
            executionDate = "2026-03-10",
        });
        Assert.Equal(HttpStatusCode.Created, firstCreate.StatusCode);
        var firstOrder = await firstCreate.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(firstOrder);

        var secondCreate = await secondSpecialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Wspolna 2",
            sapNumber = "SAP-SHARED-SPECIALIST-02",
            executionDate = "2026-03-11",
        });
        Assert.Equal(HttpStatusCode.Created, secondCreate.StatusCode);
        var secondOrder = await secondCreate.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(secondOrder);

        var legacyCreate = await firstSpecialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Legacy 3",
            sapNumber = "SAP-SHARED-SPECIALIST-LEGACY",
            executionDate = "2026-03-12",
        });
        Assert.Equal(HttpStatusCode.Created, legacyCreate.StatusCode);
        var legacyOrder = await legacyCreate.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(legacyOrder);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var legacyEntity = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == legacyOrder.OrderId);
            legacyEntity.CreatedBySpecialistAccountId = null;
            await db.SaveChangesAsync();
        }

        var firstSpecialistList = await firstSpecialistClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        var secondSpecialistList = await secondSpecialistClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");

        Assert.NotNull(firstSpecialistList);
        Assert.NotNull(secondSpecialistList);
        Assert.Contains(firstSpecialistList, row => row.OrderId == firstOrder.OrderId);
        Assert.Contains(firstSpecialistList, row => row.OrderId == legacyOrder.OrderId);
        Assert.DoesNotContain(firstSpecialistList, row => row.OrderId == secondOrder.OrderId);
        Assert.Contains(secondSpecialistList, row => row.OrderId == secondOrder.OrderId);
        Assert.Contains(secondSpecialistList, row => row.OrderId == legacyOrder.OrderId);
        Assert.DoesNotContain(secondSpecialistList, row => row.OrderId == firstOrder.OrderId);

        var firstRow = Assert.Single(firstSpecialistList, row => row.OrderId == firstOrder.OrderId);
        Assert.NotNull(firstRow.CreatedBySpecialist);
        Assert.Equal(seeded.SpecialistLogin, firstRow.CreatedBySpecialist.Login);

        var legacyRow = Assert.Single(firstSpecialistList, row => row.OrderId == legacyOrder.OrderId);
        Assert.Null(legacyRow.CreatedBySpecialist);

        var firstDetails = await firstSpecialistClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{firstOrder.OrderId}");
        Assert.NotNull(firstDetails);
        Assert.NotNull(firstDetails.CreatedBySpecialist);
        Assert.Equal(seeded.SpecialistLogin, firstDetails.CreatedBySpecialist.Login);

        var legacyDetails = await firstSpecialistClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{legacyOrder.OrderId}");
        Assert.NotNull(legacyDetails);
        Assert.Null(legacyDetails.CreatedBySpecialist);

        var directCrossSpecialistRead = await firstSpecialistClient.GetAsync($"/api/orders-v2/orders/{secondOrder.OrderId}");
        Assert.Equal(HttpStatusCode.Forbidden, directCrossSpecialistRead.StatusCode);

        var firstCoordinatorList = await firstCoordinatorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        var secondCoordinatorList = await secondCoordinatorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(firstCoordinatorList);
        Assert.NotNull(secondCoordinatorList);
        Assert.Contains(firstCoordinatorList, row => row.OrderId == firstOrder.OrderId);
        Assert.Contains(firstCoordinatorList, row => row.OrderId == secondOrder.OrderId);
        Assert.Contains(firstCoordinatorList, row => row.OrderId == legacyOrder.OrderId);
        Assert.Contains(secondCoordinatorList, row => row.OrderId == firstOrder.OrderId);
        Assert.Contains(secondCoordinatorList, row => row.OrderId == secondOrder.OrderId);
        Assert.Contains(secondCoordinatorList, row => row.OrderId == legacyOrder.OrderId);
    }

    [Fact]
    public async Task Initialization_stage_location_edit_updates_details_list_and_planning_reads()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        const string initialLocation = "Warszawa, ul. Lokalizacyjna 1";
        const string updatedLocation = "Warszawa, ul. Lokalizacyjna 77";

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = initialLocation,
            sapNumber = "SAP-LOCATION-STATE-01",
            executionDate = "2026-03-10",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var updateInitialization = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/Inicjalizacja",
            new
            {
                location = updatedLocation,
                specialistContact = "Jan Specjalista",
                partnerId = seeded.PartnerId,
                sapNumber = "SAP-LOCATION-STATE-01",
                executionDate = "2026-03-10",
            });
        Assert.Equal(HttpStatusCode.OK, updateInitialization.StatusCode);

        var details = await specialistClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.Equal(updatedLocation, details.Location);

        var list = await specialistClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(list);
        var listRow = Assert.Single(list, x => x.OrderId == created.OrderId);
        Assert.Equal(updatedLocation, listRow.Location);

        var planning = await coordinatorClient.GetFromJsonAsync<List<OrderV2PlanningCalendarItemResponse>>(
            "/api/orders-v2/planning/calendar?from=2026-03-09&to=2026-03-11");
        Assert.NotNull(planning);
        var planningRow = Assert.Single(planning, x => x.OrderId == created.OrderId);
        Assert.Equal(updatedLocation, planningRow.LocationLabel);
    }

    [Fact]
    public async Task Standard_flow_transitions_to_gotowe72h_and_returns_list_projection()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Kwiatowa 2",
            sapNumber = "SAP-001",
            executionDate = "2026-03-01",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);
        Assert.Matches("^ZLV2-\\d{8}-[A-HJ-NP-Z2-9]{8}$", created.OrderNumber);
        Assert.Equal("Draft", created.BusinessStatus);
        Assert.Equal("Inicjalizacja", created.FormStage);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateStage = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
            copperInstallationScope = "Czesciowy demontaz pionu",
            aggregatesLocation = "Dach, wysokosc ok. 4m",
            crewWorkLimitations = "Praca tylko 08:00-16:00",
            itemsToTake = "Rury miedziane",
            itemsToWarehouse = "Agregat 1x",
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, updateStage.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var details = await specialistClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.Equal("Gotowe72h", details.BusinessStatus);
        Assert.Equal("ZbieranieInformacji", details.FormStage);
        Assert.Equal("GOTOWA_DO_STARTU", details.ForemanWorkflowStatus);

        var list = await specialistClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders?status=Gotowe72h&requiresAction=true");
        Assert.NotNull(list);
        var row = Assert.Single(list, x => x.OrderId == created.OrderId);
        Assert.Equal("Gotowe72h", row.BusinessStatus);
        Assert.Equal("ZbieranieInformacji", row.FormStage);
        Assert.Equal("Warszawa, ul. Kwiatowa 2", row.Location);
        Assert.Equal("GOTOWA_DO_STARTU", row.ForemanWorkflowStatus);

        var foremanWorkflow = await specialistClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>($"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(foremanWorkflow);
        Assert.Equal(created.OrderId, foremanWorkflow.OrderId);
        Assert.Equal("GOTOWA_DO_STARTU", foremanWorkflow.ForemanWorkflowStatus);
        Assert.Equal("todo", foremanWorkflow.StepStatuses.Before);
        Assert.Equal("blocked", foremanWorkflow.StepStatuses.During);
        Assert.Equal("blocked", foremanWorkflow.StepStatuses.After);
        Assert.Equal("OpenBefore", foremanWorkflow.NextAction);
    }


    [Fact]
    public async Task Specialist_list_projection_exposes_operational_contacts_within_order_scope()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createWarehouseman = await specialistClient.PostAsJsonAsync("/api/orders-v2/warehousemen", new
        {
            firstName = "Jan",
            lastName = "Magazynier",
            phone = "+48 700 123 444",
            email = $"specialist_list_warehouseman_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var createOrderResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Inboxowa 7",
            sapNumber = "SAP-SPECIALIST-INBOX-01",
            executionDate = "2026-03-21",
        });
        Assert.Equal(HttpStatusCode.Created, createOrderResponse.StatusCode);
        var created = await createOrderResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var createDraftWithoutAssignments = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Inboxowa 8",
            sapNumber = "SAP-SPECIALIST-INBOX-02",
            executionDate = "2026-03-22",
        });
        Assert.Equal(HttpStatusCode.Created, createDraftWithoutAssignments.StatusCode);
        var draftWithoutAssignments = await createDraftWithoutAssignments.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(draftWithoutAssignments);

        var submitMinimum = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
            copperInstallationScope = "Czesciowy demontaz pionu",
            aggregatesLocation = "Dach, wysokosc ok. 4m",
            crewWorkLimitations = "Praca tylko 08:00-16:00",
            itemsToTake = "Rury miedziane",
            warehouseTransportRequired = true,
            itemsToWarehouse = "Agregat 1x",
            warehousemanId = warehouseman.WarehousemanId,
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h",
            content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var createForeman = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Adam",
            lastName = "Brygadzista",
            phone = "+48 700 222 555",
            email = $"specialist_list_foreman_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createForeman.StatusCode);
        var foreman = await createForeman.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(foreman);

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2100",
                foremanWorkerId = foreman.WorkerId,
                workerIds = new[] { foreman.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        var list = await specialistClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(list);
        var row = Assert.Single(list, x => x.OrderId == created.OrderId);
        Assert.Equal("Warszawa, ul. Inboxowa 7", row.Location);
        Assert.Equal("Anna Partner", row.PartnerContact?.FullName);
        Assert.Equal("Adam Brygadzista", row.ForemanContact?.FullName);
        Assert.Equal("Jan Magazynier", row.WarehousemanContact?.FullName);
        Assert.True(row.WarehouseTransportRequired);

        var rowWithoutAssignments = Assert.Single(list, x => x.OrderId == draftWithoutAssignments.OrderId);
        Assert.Null(rowWithoutAssignments.ForemanContact);
        Assert.Null(rowWithoutAssignments.WarehousemanContact);
        Assert.False(rowWithoutAssignments.WarehouseTransportRequired);
    }


    [Fact]
    public async Task Dashboard_requires_action_lists_include_submitted_order_for_specialist_and_coordinator()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Dashboard 99",
            sapNumber = "SAP-DASH-REQ-1",
            executionDate = "2026-03-10",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var specialistRows = await specialistClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(specialistRows);
        Assert.Contains(specialistRows, x => x.OrderId == created.OrderId);

        var specialistRequiresActionRows = await specialistClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders?requiresAction=true");
        Assert.NotNull(specialistRequiresActionRows);
        Assert.Contains(specialistRequiresActionRows, x => x.OrderId == created.OrderId);

        var coordinatorRows = await coordinatorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(coordinatorRows);
        Assert.Contains(coordinatorRows, x => x.OrderId == created.OrderId);

        var coordinatorRequiresActionRows = await coordinatorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders?requiresAction=true");
        Assert.NotNull(coordinatorRequiresActionRows);
        Assert.Contains(coordinatorRequiresActionRows, x => x.OrderId == created.OrderId);
    }


    [Fact]
    public async Task Planning_calendar_marks_order_as_missing_details_even_when_estimate_exists()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Kalendarzowa 7",
            sapNumber = "SAP-CALENDAR-01",
            executionDate = "2026-03-01",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var workerAResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 222 211",
            email = $"calendar_worker_a_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerAResponse.StatusCode);
        var workerA = await workerAResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var workerBResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ola",
            lastName = "Monter",
            phone = "+48 700 222 212",
            email = $"calendar_worker_b_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerBResponse.StatusCode);
        var workerB = await workerBResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var coordinatorStageUpdate = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2500",
                foremanWorkerId = workerA.WorkerId,
                workerIds = new[] { workerA.WorkerId, workerB.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, coordinatorStageUpdate.StatusCode);

        var planning = await coordinatorClient.GetFromJsonAsync<List<OrderV2PlanningCalendarItemResponse>>(
            "/api/orders-v2/planning/calendar?from=2026-03-01&to=2026-03-14");
        Assert.NotNull(planning);

        var entry = Assert.Single(planning, x => x.OrderId == created.OrderId);
        Assert.Equal("2026-03-01", entry.ExecutionDate);
        Assert.Equal("MissingDetails", entry.CalendarCompletenessStatus);
        Assert.True(entry.EstimateProvided);
        Assert.False(entry.SubcontractorAssigned);
        Assert.False(entry.CrewReady);
        Assert.False(string.IsNullOrWhiteSpace(entry.LocationLabel));
        Assert.False(string.IsNullOrWhiteSpace(entry.SpecialistLabel));
        Assert.False(string.IsNullOrWhiteSpace(entry.PartnerLabel));
    }


    [Fact]
    public async Task Planning_calendar_and_list_gate_workDocumentation_seal_on_modernization_protocol()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);
        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);
        var seedCompletedWorkDocumentation = await _fixture.Client.PostAsync($"/api/test/orders-v2/orders/{orderId}/seed-complete-foreman-work-documentation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedCompletedWorkDocumentation.StatusCode);

        var planningBeforeSeal = await coordinatorClient.GetFromJsonAsync<List<OrderV2PlanningCalendarItemResponse>>(
            "/api/orders-v2/planning/calendar?from=2026-03-20&to=2026-03-30");
        Assert.NotNull(planningBeforeSeal);
        var entryBeforeSeal = Assert.Single(planningBeforeSeal, x => x.OrderId == orderId);
        Assert.Equal("AwaitingWorkDocumentationSeal", entryBeforeSeal.CalendarCompletenessStatus);
        Assert.True(entryBeforeSeal.EstimateProvided);
        Assert.False(entryBeforeSeal.SubcontractorAssigned);
        Assert.True(entryBeforeSeal.CrewReady);

        var listBeforeSeal = await coordinatorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(listBeforeSeal);
        var listRowBeforeSeal = Assert.Single(listBeforeSeal, x => x.OrderId == orderId);
        Assert.False(listRowBeforeSeal.WorkDocumentationReadyForSealing ?? true);
        Assert.False(listRowBeforeSeal.SealedWorkDocumentationCreated ?? true);

        var generateGeneratedWorkDocumentation = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, orderId);
        Assert.Equal(HttpStatusCode.OK, generateGeneratedWorkDocumentation.StatusCode);

        var approveWorkDocumentation = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/work-documentation/coordinator-approval",
            content: null);
        var approveWorkDocumentationPayload = await approveWorkDocumentation.Content.ReadAsStringAsync();
        Assert.True(
            approveWorkDocumentation.StatusCode == HttpStatusCode.OK,
            $"Approve coordinator workDocumentation failed: {(int)approveWorkDocumentation.StatusCode} {approveWorkDocumentation.StatusCode} {approveWorkDocumentationPayload}");

        var listReadyForSeal = await coordinatorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(listReadyForSeal);
        var listRowReadyForSeal = Assert.Single(listReadyForSeal, x => x.OrderId == orderId);
        Assert.True(listRowReadyForSeal.WorkDocumentationReadyForSealing ?? false);
        Assert.False(listRowReadyForSeal.SealedWorkDocumentationCreated ?? true);

        var planningBeforeProtocol = await coordinatorClient.GetFromJsonAsync<List<OrderV2PlanningCalendarItemResponse>>(
            "/api/orders-v2/planning/calendar?from=2026-03-20&to=2026-03-30");
        Assert.NotNull(planningBeforeProtocol);
        var entryBeforeProtocol = Assert.Single(planningBeforeProtocol, x => x.OrderId == orderId);
        Assert.Equal("AwaitingModernizationProtocol", entryBeforeProtocol.CalendarCompletenessStatus);

        await ApproveModernizationProtocolForExecution(coordinatorClient, partnerClient, orderId);

        var markExecutionDone = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.OK, markExecutionDone.StatusCode);

        var detailsAfterSeal = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{orderId}");
        Assert.NotNull(detailsAfterSeal);
        Assert.NotNull(detailsAfterSeal.StageData?.Invoice?.SealedWorkDocumentationPdf);
        Assert.Equal("sealed", detailsAfterSeal.StageData?.Invoice?.SealedWorkDocumentationPdf?.Status);

        var listAfterSeal = await coordinatorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(listAfterSeal);
        var listRowAfterSeal = Assert.Single(listAfterSeal, x => x.OrderId == orderId);
        Assert.False(listRowAfterSeal.WorkDocumentationReadyForSealing ?? true);
        Assert.True(listRowAfterSeal.SealedWorkDocumentationCreated ?? false);

        var planningAfterApproval = await coordinatorClient.GetFromJsonAsync<List<OrderV2PlanningCalendarItemResponse>>(
            "/api/orders-v2/planning/calendar?from=2026-03-20&to=2026-03-30");
        Assert.NotNull(planningAfterApproval);
        var entryAfterApproval = Assert.Single(planningAfterApproval, x => x.OrderId == orderId);
        Assert.Equal("Complete", entryAfterApproval.CalendarCompletenessStatus);
    }


    [Fact]
    public async Task Planning_calendar_exposes_missing_crew_for_delegated_orders()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Obsadowa 44",
            sapNumber = "SAP-CALENDAR-CREW-01",
            executionDate = "2026-03-06",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var technicalUpdate = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
            copperInstallationScope = "Czesciowy demontaz pionu",
            aggregatesLocation = "Dach, wysokosc ok. 4m",
            crewWorkLimitations = "Praca tylko 08:00-16:00",
            itemsToTake = "Rury miedziane",
            itemsToWarehouse = "Agregat 1x",
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, technicalUpdate.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment",
            new { subcontractorId = seeded.SubcontractorId });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var coordinatorStageUpdate = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "3100",
            });
        Assert.Equal(HttpStatusCode.OK, coordinatorStageUpdate.StatusCode);

        var planning = await coordinatorClient.GetFromJsonAsync<List<OrderV2PlanningCalendarItemResponse>>(
            "/api/orders-v2/planning/calendar?from=2026-03-01&to=2026-03-14");
        Assert.NotNull(planning);

        var entry = Assert.Single(planning, x => x.OrderId == created.OrderId);
        Assert.Equal("MissingEstimate", entry.CalendarCompletenessStatus);
        Assert.True(entry.EstimateProvided);
        Assert.True(entry.SubcontractorAssigned);
        Assert.False(entry.CrewReady);
    }


    [Fact]
    public async Task Four_stage_lifecycle_uses_new_stage_names_and_allows_invoice_closure()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Etapowa 21",
            sapNumber = "SAP-4-STAGES-01",
            executionDate = "2026-05-12",
        });
        var createPayload = await createResponse.Content.ReadAsStringAsync();
        Assert.True(
            createResponse.StatusCode == HttpStatusCode.Created,
            $"Create order failed: {(int)createResponse.StatusCode} {createResponse.StatusCode} {createPayload}");
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);
        Assert.Equal("Inicjalizacja", created.FormStage);
        Assert.Equal("Draft", created.BusinessStatus);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var detailsAfterSubmit = await specialistClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterSubmit);
        Assert.Equal("ZbieranieInformacji", detailsAfterSubmit.FormStage);

        var updateStage = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
            copperInstallationScope = "Czesciowy demontaz pionu",
            aggregatesLocation = "Dach, wysokosc ok. 4m",
            crewWorkLimitations = "Praca tylko 08:00-16:00",
            itemsToTake = "Rury miedziane",
            itemsToWarehouse = "Agregat 1x",
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, updateStage.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerAResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 111 211",
            email = $"four_stage_worker_a_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerAResponse.StatusCode);
        var workerA = await workerAResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var workerBResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ola",
            lastName = "Monter",
            phone = "+48 700 111 212",
            email = $"four_stage_worker_b_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerBResponse.StatusCode);
        var workerB = await workerBResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2100",
                foremanWorkerId = workerA.WorkerId,
                workerIds = new[] { workerA.WorkerId, workerB.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var seedPendingWorkDocumentation = await _fixture.Client.PostAsync($"/api/test/orders-v2/orders/{created.OrderId}/seed-pending-foreman-before-work-documentation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingWorkDocumentation.StatusCode);

        var detailsAfterStartExecution = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterStartExecution);
        Assert.Equal("WRealizacji", detailsAfterStartExecution.FormStage);
        Assert.Equal("WRealizacji", detailsAfterStartExecution.BusinessStatus);

        var foremanWorkflowAfterStart = await coordinatorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>($"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(foremanWorkflowAfterStart);
        Assert.NotNull(foremanWorkflowAfterStart.BeforePartnerConfirmation);
        Assert.Null(foremanWorkflowAfterStart.BeforePartnerConfirmation.ConfirmedAt);

            var seedCompletedWorkDocumentation = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{created.OrderId}/seed-complete-foreman-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedCompletedWorkDocumentation.StatusCode);

        var markExecutionDone = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.Conflict, markExecutionDone.StatusCode);

        var generateGeneratedWorkDocumentation = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, generateGeneratedWorkDocumentation.StatusCode);

        var approveWorkDocumentation = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/coordinator-approval",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approveWorkDocumentation.StatusCode);

        markExecutionDone = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.Conflict, markExecutionDone.StatusCode);
        var markExecutionDoneError = await markExecutionDone.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(markExecutionDoneError);
        Assert.Contains(markExecutionDoneError.FieldErrors ?? [], x => x.Field == "modernizationProtocolReviewStatus");

        var generateProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/generate", content: null);
        Assert.Equal(HttpStatusCode.OK, generateProtocol.StatusCode);

        var uploadSignedProtocol = await UploadSignedModernizationProtocol(partnerClient, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, uploadSignedProtocol.StatusCode);

        var approveSignedProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/approve", content: null);
        Assert.Equal(HttpStatusCode.OK, approveSignedProtocol.StatusCode);

        markExecutionDone = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.OK, markExecutionDone.StatusCode);

        var detailsAfterExecutionDone = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterExecutionDone);
        Assert.Equal("WystawianieFaktury", detailsAfterExecutionDone.FormStage);
        Assert.Equal("WystawianieFaktury", detailsAfterExecutionDone.BusinessStatus);
        Assert.NotNull(detailsAfterExecutionDone.StageData?.Invoice?.SealedWorkDocumentationPdf);
        Assert.Equal("sealed", detailsAfterExecutionDone.StageData?.Invoice?.SealedWorkDocumentationPdf?.Status);

        var markInvoiceIssued = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkInvoiceIssued", content: null);
        Assert.Equal(HttpStatusCode.OK, markInvoiceIssued.StatusCode);

        var detailsAfterInvoice = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterInvoice);
        Assert.Equal("WystawianieFaktury", detailsAfterInvoice.FormStage);
        Assert.Equal("FakturaWystawiona", detailsAfterInvoice.BusinessStatus);
    }

    [Fact]
    public async Task Mark_execution_done_requires_approved_modernization_protocol()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 3, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Fakturowa 44",
            sapNumber = "SAP-INVOICE-BLOCK-1",
            executionDate = "2026-05-13",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
            copperInstallationScope = "Demontaz pionu",
            aggregatesLocation = "Dach",
            crewWorkLimitations = "Praca 08:00-16:00",
            itemsToTake = "Rury miedziane",
            itemsToWarehouse = "Agregat",
            additionalInformation = "Koordynator na miejscu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 555 555",
            email = $"invoice_block_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2300",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var seedCompletedWorkDocumentation = await _fixture.Client.PostAsync($"/api/test/orders-v2/orders/{created.OrderId}/seed-complete-foreman-work-documentation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedCompletedWorkDocumentation.StatusCode);

        var generateGeneratedWorkDocumentation = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, generateGeneratedWorkDocumentation.StatusCode);

        var approveWorkDocumentation = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/coordinator-approval",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approveWorkDocumentation.StatusCode);

        var markExecutionDone = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.Conflict, markExecutionDone.StatusCode);

        var error = await markExecutionDone.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(error);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", error.Code);
        Assert.Equal(
            ["modernizationProtocolReviewStatus"],
            (error.FieldErrors ?? []).Select(x => x.Field).Distinct().ToArray());

        // The signed protocol must be approved; upload alone is not enough.
        var generateProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/generate", content: null);
        Assert.Equal(HttpStatusCode.OK, generateProtocol.StatusCode);

        var uploadSignedProtocol = await UploadSignedModernizationProtocol(partnerClient, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, uploadSignedProtocol.StatusCode);

        var markExecutionDoneWhilePendingReview = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.Conflict, markExecutionDoneWhilePendingReview.StatusCode);

        var pendingReviewError = await markExecutionDoneWhilePendingReview.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(pendingReviewError);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", pendingReviewError.Code);
        Assert.Equal(
            ["modernizationProtocolReviewStatus"],
            (pendingReviewError.FieldErrors ?? []).Select(x => x.Field).Distinct().ToArray());

        var approveSignedProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/approve", content: null);
        Assert.Equal(HttpStatusCode.OK, approveSignedProtocol.StatusCode);

        markExecutionDone = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.OK, markExecutionDone.StatusCode);
    }


    [Fact]
    public async Task Generated_work_documentation_pdf_can_be_downloaded_after_current_flow_generation()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. WorkDocumentationowa 19",
            sapNumber = "SAP-WORK_DOCUMENTATION-DOWNLOAD-1",
            executionDate = "2026-03-02",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
            copperInstallationScope = "Czesciowy demontaz pionu",
            aggregatesLocation = "Dach, wysokosc ok. 4m",
            crewWorkLimitations = "Praca tylko 08:00-16:00",
            itemsToTake = "Rury miedziane",
            itemsToWarehouse = "Agregat 1x",
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerAResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 111 911",
            email = $"work_documentation_download_worker_a_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerAResponse.StatusCode);
        var workerA = await workerAResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var workerBResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ola",
            lastName = "Monter",
            phone = "+48 700 111 912",
            email = $"work_documentation_download_worker_b_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerBResponse.StatusCode);
        var workerB = await workerBResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2100",
                foremanWorkerId = workerA.WorkerId,
                workerIds = new[] { workerA.WorkerId, workerB.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var seedCompletedWorkDocumentation = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{created.OrderId}/seed-complete-foreman-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedCompletedWorkDocumentation.StatusCode);

        var generate = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);

        var metadata = await coordinatorClient.GetFromJsonAsync<JsonObject>(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/generated-pdf");
        Assert.NotNull(metadata);
        Assert.Equal("current", metadata["status"]?.GetValue<string>());

        var download = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/work-documentation/generated-pdf/download");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("application/pdf", download.Content.Headers.ContentType?.MediaType);
        Assert.NotNull(download.Content.Headers.ContentDisposition);
        Assert.Equal($"dokumentacja-prac-{created.OrderNumber}.pdf", download.Content.Headers.ContentDisposition?.FileNameStar);

        var bytes = await download.Content.ReadAsByteArrayAsync();
        Assert.NotEmpty(bytes);
    }


    [Fact]
    public async Task Legacy_work_documentation_upload_route_is_not_available_for_coordinator()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateDraftOrder(
            specialistClient,
            seeded,
            "SAP-LEGACY-EXEC-ROUTE",
            "Warszawa, ul. Legacy Route 1");

        using var multipart = new MultipartFormDataContent();
        using var fileContent = new ByteArrayContent("%PDF-1.4\n%%EOF"u8.ToArray());
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        multipart.Add(fileContent, "file", "legacy.pdf");

        var legacyUpload = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/work-documentation",
            multipart);

        Assert.Equal(HttpStatusCode.NotFound, legacyUpload.StatusCode);
    }


    [Fact]
    public async Task Legacy_signed_work_documentation_routes_are_removed()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateDraftOrder(
            specialistClient,
            seeded,
            "SAP-LEGACY-SIGNED-WD",
            "Warszawa, ul. Legacy Signed 1");

        using var multipart = new MultipartFormDataContent();
        using var fileContent = new ByteArrayContent("%PDF-1.4\n%%EOF"u8.ToArray());
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        multipart.Add(fileContent, "file", "signed.pdf");

        var upload = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/signed-work-documentation",
            multipart);
        Assert.Equal(HttpStatusCode.NotFound, upload.StatusCode);

        var approve = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/signed-work-documentation/review/approve",
            content: null);
        Assert.Equal(HttpStatusCode.NotFound, approve.StatusCode);

        var requestRevision = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/signed-work-documentation/review/request-revision",
            new { note = "Brakuje podpisu." });
        Assert.Equal(HttpStatusCode.NotFound, requestRevision.StatusCode);

        var download = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{orderId}/signed-work-documentation/download");
        Assert.Equal(HttpStatusCode.NotFound, download.StatusCode);

        var historyDownload = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{orderId}/signed-work-documentation/submissions/{Guid.NewGuid()}/download");
        Assert.Equal(HttpStatusCode.NotFound, historyDownload.StatusCode);
    }


    [Fact]
    public async Task Specialist_can_upload_and_download_technical_pdfs()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Techniczna 21",
            sapNumber = "SAP-TECH-PDF-1",
            executionDate = "2026-03-02",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var uploadOld = await UploadTechnicalPdf(specialistClient, created.OrderId, "old", "old-tech.pdf");
        Assert.Equal(HttpStatusCode.OK, uploadOld.StatusCode);
        var uploadNew = await UploadTechnicalPdf(specialistClient, created.OrderId, "new", "new-tech.pdf");
        Assert.Equal(HttpStatusCode.OK, uploadNew.StatusCode);

        var details = await specialistClient.GetFromJsonAsync<JsonObject>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        var oldPath = details?["stageData"]?["dataCollection"]?["specialistTechnical"]?["oldTechnologyPdf"]?.GetValue<string>();
        var newPath = details?["stageData"]?["dataCollection"]?["specialistTechnical"]?["newTechnologyPdf"]?.GetValue<string>();
        Assert.False(string.IsNullOrWhiteSpace(oldPath));
        Assert.False(string.IsNullOrWhiteSpace(newPath));
        Assert.True(File.Exists(oldPath));
        Assert.True(File.Exists(newPath));
        Assert.Matches(@"^old-tech_\d{17}\.pdf$", Path.GetFileName(oldPath));
        Assert.Matches(@"^new-tech_\d{17}\.pdf$", Path.GetFileName(newPath));

        var downloadOld = await specialistClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/technical-pdf/old");
        Assert.Equal(HttpStatusCode.OK, downloadOld.StatusCode);
        Assert.Equal("application/pdf", downloadOld.Content.Headers.ContentType?.MediaType);
        Assert.NotNull(downloadOld.Content.Headers.ContentDisposition);
        Assert.Equal("old-tech.pdf", downloadOld.Content.Headers.ContentDisposition?.FileName?.Trim('"'));
        var oldBytes = await downloadOld.Content.ReadAsByteArrayAsync();
        Assert.NotEmpty(oldBytes);

        var downloadNew = await specialistClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/technical-pdf/new");
        Assert.Equal(HttpStatusCode.OK, downloadNew.StatusCode);
        Assert.Equal("application/pdf", downloadNew.Content.Headers.ContentType?.MediaType);
        Assert.NotNull(downloadNew.Content.Headers.ContentDisposition);
        Assert.Equal("new-tech.pdf", downloadNew.Content.Headers.ContentDisposition?.FileName?.Trim('"'));
        var newBytes = await downloadNew.Content.ReadAsByteArrayAsync();
        Assert.NotEmpty(newBytes);
    }


}


