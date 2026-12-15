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
    public async Task Coordinator_can_update_data_collection_stage_with_crew_data()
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
            location = "Warszawa, ul. Etapowa 23",
            sapNumber = "SAP-STAGE2-COORD-01",
            executionDate = "2026-03-02",
        });

        var createResponseBody = await createResponse.Content.ReadAsStringAsync();
        Assert.True(
            createResponse.StatusCode == HttpStatusCode.Created,
            $"Expected Created, got {createResponse.StatusCode}: {createResponseBody}");
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var workerAResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 111 301",
            email = $"stage2_coord_worker_a_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerAResponse.StatusCode);
        var workerA = await workerAResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var workerBResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ola",
            lastName = "Monter",
            phone = "+48 700 111 302",
            email = $"stage2_coord_worker_b_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerBResponse.StatusCode);
        var workerB = await workerBResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2200",
                foremanWorkerId = workerA.WorkerId,
                workerIds = new[] { workerA.WorkerId, workerB.WorkerId },
                subcontractorId = string.Empty,
            });

        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var details = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.NotNull(details.StageData);
        Assert.NotNull(details.StageData.DataCollection);
        Assert.NotNull(details.StageData.DataCollection.CoordinatorCrew);
        Assert.True(details.StageData.DataCollection.CoordinatorCrew.Complete);
        Assert.Equal(workerA.WorkerId, details.StageData.DataCollection.CoordinatorCrew.ForemanWorkerId);
        Assert.Contains(workerA.WorkerId, details.StageData.DataCollection.CoordinatorCrew.WorkerIds);
        Assert.Contains(workerB.WorkerId, details.StageData.DataCollection.CoordinatorCrew.WorkerIds);
    }


    [Fact]
    public async Task Start_execution_is_blocked_without_complete_data_collection_from_specialist()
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
            location = "Warszawa, ul. Etapowa 24A",
            sapNumber = "SAP-STAGE2-GATE-SPEC-01",
            executionDate = "2026-03-03",
        });

        var createResponseBody = await createResponse.Content.ReadAsStringAsync();
        Assert.True(
            createResponse.StatusCode == HttpStatusCode.Created,
            $"Expected Created, got {createResponse.StatusCode}: {createResponseBody}");
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerAResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 111 311",
            email = $"stage2_spec_gate_worker_a_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerAResponse.StatusCode);
        var workerA = await workerAResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var workerBResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ola",
            lastName = "Monter",
            phone = "+48 700 111 312",
            email = $"stage2_spec_gate_worker_b_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerBResponse.StatusCode);
        var workerB = await workerBResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2300",
                foremanWorkerId = workerA.WorkerId,
                workerIds = new[] { workerA.WorkerId, workerB.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.Conflict, startExecution.StatusCode);
        var payload = await startExecution.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_TRANSITION_NOT_ALLOWED", payload.Code);
    }


    [Fact]
    public async Task Start_execution_is_blocked_without_complete_data_collection_from_coordinator()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Etapowa 24",
            sapNumber = "SAP-STAGE2-GATE-01",
            executionDate = "2026-03-03",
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

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.Conflict, startExecution.StatusCode);
        var payload = await startExecution.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_TRANSITION_NOT_ALLOWED", payload.Code);
    }


    [Fact]
    public async Task Order_details_include_stage_data_snapshot_for_data_collection()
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
            location = "Warszawa, ul. Etapowa 25",
            sapNumber = "SAP-STAGE2-SNAPSHOT-01",
            executionDate = "2026-03-04",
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

        var detailsResponse = await specialistClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}");
        Assert.Equal(HttpStatusCode.OK, detailsResponse.StatusCode);
        var detailsJson = await detailsResponse.Content.ReadAsStringAsync();

        using var document = JsonDocument.Parse(detailsJson);
        var root = document.RootElement;
        Assert.True(root.TryGetProperty("stageData", out var stageData));
        Assert.True(stageData.TryGetProperty("dataCollection", out var dataCollection));
        Assert.True(dataCollection.TryGetProperty("specialistTechnical", out var specialistTechnical));
        Assert.Equal("Likwidacja", specialistTechnical.GetProperty("activityDescription").GetString());
        Assert.Equal("U ochrony", specialistTechnical.GetProperty("keysLocation").GetString());
    }

    [Fact]
    public async Task Specialist_technical_stage_rejects_activity_description_outside_whitelist()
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
            location = "Warszawa, ul. Etapowa 26",
            sapNumber = "SAP-STAGE2-ACTIVITY-INVALID-01",
            executionDate = "2026-03-04",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Kasacja",
            keysLocation = "U ochrony",
        });

        Assert.Equal(HttpStatusCode.BadRequest, updateTechnical.StatusCode);
        var payload = await updateTechnical.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], x => x.Field == "activityDescription");
    }


    [Fact]
    public async Task Coordinator_can_revoke_subcontractor_delegation_and_clear_assignment_state()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Katowice, ul. Delegacyjna 34",
            sapNumber = "SAP-REV-DEL-01",
            executionDate = "2026-03-18",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var createOwnWorker = await subcontractorClient.PostAsJsonAsync("/api/orders-v2/subcontractor/workers", new
        {
            firstName = "Pod",
            lastName = "Monter",
            phone = "+48 700 377 488",
            email = $"sub_revoke_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createOwnWorker.StatusCode);
        var ownWorker = await createOwnWorker.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(ownWorker);

        var completeCrew = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment/complete",
            new
            {
                foremanWorkerId = ownWorker.WorkerId,
                workerIds = new[] { ownWorker.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, completeCrew.StatusCode);

        var revoke = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment/revoke", content: null);
        Assert.Equal(HttpStatusCode.OK, revoke.StatusCode);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var hasAssignment = await db.Set<OrderV2SubcontractorAssignmentEntity>()
                .AsNoTracking()
                .AnyAsync(x => x.OrderId == created.OrderId);

            Assert.False(hasAssignment);
        }

        var history = await coordinatorClient.GetFromJsonAsync<List<OrderV2HistoryItemResponse>>($"/api/orders-v2/orders/{created.OrderId}/history");
        Assert.NotNull(history);
        Assert.Contains(history, x => x.EventType == "SubcontractorAssignmentRevoked");
    }


    [Fact]
    public async Task Coordinator_delegation_clears_previously_saved_crew_and_revoke_does_not_restore_it()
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
            location = "Katowice, ul. Delegacyjna 35",
            sapNumber = "SAP-REV-DEL-CREW-01",
            executionDate = "2026-03-19",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var createWorkerA = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 388 401",
            email = $"delegation_clear_a_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorkerA.StatusCode);
        var workerA = await createWorkerA.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var createWorkerB = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ola",
            lastName = "Monter",
            phone = "+48 700 388 402",
            email = $"delegation_clear_b_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorkerB.StatusCode);
        var workerB = await createWorkerB.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var saveCrew = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2400",
                foremanWorkerId = workerA.WorkerId,
                workerIds = new[] { workerA.WorkerId, workerB.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, saveCrew.StatusCode);

        var beforeDelegation = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(beforeDelegation);
        Assert.NotNull(beforeDelegation.StageData);
        Assert.NotNull(beforeDelegation.StageData.DataCollection);
        Assert.NotNull(beforeDelegation.StageData.DataCollection.CoordinatorCrew);
        Assert.Equal(workerA.WorkerId, beforeDelegation.StageData.DataCollection.CoordinatorCrew.ForemanWorkerId);
        Assert.Contains(workerA.WorkerId, beforeDelegation.StageData.DataCollection.CoordinatorCrew.WorkerIds);
        Assert.Contains(workerB.WorkerId, beforeDelegation.StageData.DataCollection.CoordinatorCrew.WorkerIds);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var afterDelegation = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(afterDelegation);
        Assert.NotNull(afterDelegation.StageData);
        Assert.NotNull(afterDelegation.StageData.DataCollection);
        Assert.NotNull(afterDelegation.StageData.DataCollection.CoordinatorCrew);
        Assert.Null(afterDelegation.StageData.DataCollection.CoordinatorCrew.ForemanWorkerId);
        Assert.Empty(afterDelegation.StageData.DataCollection.CoordinatorCrew.WorkerIds);
        Assert.True(afterDelegation.StageData.DataCollection.CoordinatorCrew.Complete);

        var revoke = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment/revoke", content: null);
        Assert.Equal(HttpStatusCode.OK, revoke.StatusCode);

        var afterRevoke = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(afterRevoke);
        Assert.NotNull(afterRevoke.StageData);
        Assert.NotNull(afterRevoke.StageData.DataCollection);
        Assert.NotNull(afterRevoke.StageData.DataCollection.CoordinatorCrew);
        Assert.Null(afterRevoke.StageData.DataCollection.CoordinatorCrew.ForemanWorkerId);
        Assert.Empty(afterRevoke.StageData.DataCollection.CoordinatorCrew.WorkerIds);
        Assert.False(afterRevoke.StageData.DataCollection.CoordinatorCrew.Complete);
    }


    [Fact]
    public async Task Subcontractor_order_scope_includes_only_assigned_orders_and_revoked_order_disappears_immediately()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var assignedCreate = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Scope 1",
            sapNumber = "SAP-SCOPE-ASSIGNED-1",
            executionDate = "2026-03-15",
        });
        Assert.Equal(HttpStatusCode.Created, assignedCreate.StatusCode);
        var assignedOrder = await assignedCreate.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(assignedOrder);

        var assignedSubmit = await specialistClient.PostAsync($"/api/orders-v2/orders/{assignedOrder.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, assignedSubmit.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{assignedOrder.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var unassignedCreate = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Scope 2",
            sapNumber = "SAP-SCOPE-UNASSIGNED-1",
            executionDate = "2026-03-16",
        });
        Assert.Equal(HttpStatusCode.Created, unassignedCreate.StatusCode);
        var unassignedOrder = await unassignedCreate.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(unassignedOrder);

        var unassignedSubmit = await specialistClient.PostAsync($"/api/orders-v2/orders/{unassignedOrder.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, unassignedSubmit.StatusCode);

        var listBeforeRevoke = await subcontractorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(listBeforeRevoke);
        Assert.Contains(listBeforeRevoke, x => x.OrderId == assignedOrder.OrderId);
        Assert.DoesNotContain(listBeforeRevoke, x => x.OrderId == unassignedOrder.OrderId);

        var unassignedDetails = await subcontractorClient.GetAsync($"/api/orders-v2/orders/{unassignedOrder.OrderId}");
        Assert.Equal(HttpStatusCode.Forbidden, unassignedDetails.StatusCode);

        var revoke = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{assignedOrder.OrderId}/subcontractor-assignment/revoke", content: null);
        Assert.Equal(HttpStatusCode.OK, revoke.StatusCode);

        var listAfterRevoke = await subcontractorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(listAfterRevoke);
        Assert.DoesNotContain(listAfterRevoke, x => x.OrderId == assignedOrder.OrderId);
        Assert.DoesNotContain(listAfterRevoke, x => x.OrderId == unassignedOrder.OrderId);

        var revokedDetails = await subcontractorClient.GetAsync($"/api/orders-v2/orders/{assignedOrder.OrderId}");
        Assert.Equal(HttpStatusCode.Forbidden, revokedDetails.StatusCode);
    }


    [Fact]
    public async Task Specialist_technical_stage_allows_partial_save_and_keeps_not_ready_status()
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
            location = "Warszawa, ul. Walidacyjna 2",
            sapNumber = "SAP-VAL-TECH-01",
            executionDate = "2026-03-16",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var updateStage = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
        });

        Assert.Equal(HttpStatusCode.OK, updateStage.StatusCode);
        var details = await updateStage.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(details);
        Assert.Equal("DoUzupelnienia", details.BusinessStatus);
        Assert.Equal("ZbieranieInformacji", details.FormStage);
        Assert.NotNull(details.StageData);
        Assert.NotNull(details.StageData.DataCollection);
        Assert.NotNull(details.StageData.DataCollection.SpecialistTechnical);
        Assert.Equal("U ochrony", details.StageData.DataCollection.SpecialistTechnical.KeysLocation);
        Assert.Equal("Maska FFP2", details.StageData.DataCollection.SpecialistTechnical.WorkGuidelines);
        Assert.False(details.StageData.DataCollection.SpecialistTechnical.Complete);
    }


    [Fact]
    public async Task Specialist_technical_stage_allows_partial_warehouse_transport_save_without_assignment()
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
            location = "Warszawa, ul. Magazyn Partial 2",
            sapNumber = "SAP-VAL-TECH-WH-PARTIAL-01",
            executionDate = "2026-03-16",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var updateStage = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            activityDescription = "Likwidacja",
            keysLocation = "U ochrony",
            oldTechnologyPdf = "https://example.test/old.pdf",
            newTechnologyPdf = "https://example.test/new.pdf",
            workGuidelines = "Maska FFP2",
            copperInstallationScope = "Czesciowy demontaz pionu",
            crewWorkLimitations = "Praca tylko 08:00-16:00",
            itemsToTake = "Rury miedziane",
            warehouseTransportRequired = true,
        });

        Assert.Equal(HttpStatusCode.OK, updateStage.StatusCode);
        var details = await updateStage.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(details);
        Assert.Equal("DoUzupelnienia", details.BusinessStatus);
        Assert.NotNull(details.StageData);
        Assert.NotNull(details.StageData.DataCollection);
        Assert.NotNull(details.StageData.DataCollection.SpecialistTechnical);
        Assert.True(details.StageData.DataCollection.SpecialistTechnical.WarehouseTransportRequired);
        Assert.Equal(string.Empty, details.StageData.DataCollection.SpecialistTechnical.ItemsToWarehouse);
        Assert.Null(details.StageData.DataCollection.SpecialistTechnical.WarehousemanId);
        Assert.False(details.StageData.DataCollection.SpecialistTechnical.Complete);
    }


    [Fact]
    public async Task Specialist_technical_stage_persists_warehouse_transport_assignment_and_exposes_it_in_details()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createWarehouseman = await specialistClient.PostAsJsonAsync("/api/orders-v2/warehousemen", new
        {
            firstName = "Jan",
            lastName = "Magazynier",
            phone = "+48 700 123 444",
            email = $"warehouseman_stage2_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Magazynowa 10",
            sapNumber = "SAP-WAREHOUSE-01",
            executionDate = "2026-12-16",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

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
            warehouseTransportRequired = true,
            itemsToWarehouse = "Agregat 1x",
            warehousemanId = warehouseman.WarehousemanId,
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });

        Assert.Equal(HttpStatusCode.OK, updateStage.StatusCode);

        var details = await specialistClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.NotNull(details.StageData);
        Assert.NotNull(details.StageData.DataCollection);
        Assert.NotNull(details.StageData.DataCollection.SpecialistTechnical);
        Assert.True(details.StageData.DataCollection.SpecialistTechnical.WarehouseTransportRequired);
        Assert.Equal("Agregat 1x", details.StageData.DataCollection.SpecialistTechnical.ItemsToWarehouse);
        Assert.Equal(warehouseman.WarehousemanId, details.StageData.DataCollection.SpecialistTechnical.WarehousemanId);
        Assert.Equal("Jan Magazynier", details.StageData.DataCollection.SpecialistTechnical.WarehousemanName);
    }


    [Fact]
    public async Task Coordinator_can_manage_client_warehouse_objects_and_details_return_persisted_records()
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
            phone = "+48 700 123 445",
            email = $"warehouseman_objects_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Obiektowa 14",
            sapNumber = "SAP-WAREHOUSE-OBJECTS-01",
            executionDate = "2026-12-17",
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
            warehouseTransportRequired = true,
            itemsToWarehouse = "2 regaly biale, lada",
            warehousemanId = warehouseman.WarehousemanId,
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, technicalUpdate.StatusCode);

        var workerAResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 111 303",
            email = $"warehouse_objects_worker_a_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerAResponse.StatusCode);
        var workerA = await workerAResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var workerBResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ola",
            lastName = "Monter",
            phone = "+48 700 111 304",
            email = $"warehouse_objects_worker_b_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerBResponse.StatusCode);
        var workerB = await workerBResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var firstSave = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new[]
            {
                new { name = "Regał biały 1" },
                new { name = "Lada" },
            });
        Assert.Equal(HttpStatusCode.OK, firstSave.StatusCode);
        var firstDetails = await firstSave.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(firstDetails);
        Assert.NotNull(firstDetails.StageData?.DataCollection?.WarehouseDeliveryObjects);
        Assert.Equal(2, firstDetails.StageData.DataCollection.WarehouseDeliveryObjects.Count);

        var firstObject = firstDetails.StageData.DataCollection.WarehouseDeliveryObjects[0];
        var secondSave = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new object[]
            {
                new
                {
                    objectId = firstObject.ObjectId,
                    name = "Regał biały 1 poprawiony",
                },
                new
                {
                    name = "Komplet wieszakow - strefa A",
                },
            });
        Assert.Equal(HttpStatusCode.OK, secondSave.StatusCode);

        var details = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.NotNull(details.StageData);
        Assert.NotNull(details.StageData.DataCollection);
        Assert.NotNull(details.StageData.DataCollection.WarehouseDeliveryObjects);
        Assert.Equal(2, details.StageData.DataCollection.WarehouseDeliveryObjects.Count);

        var updatedFirstObject = details.StageData.DataCollection.WarehouseDeliveryObjects[0];
        var newSecondObject = details.StageData.DataCollection.WarehouseDeliveryObjects[1];
        Assert.Equal(firstObject.ObjectId, updatedFirstObject.ObjectId);
        Assert.Equal("Regał biały 1 poprawiony", updatedFirstObject.Name);
        Assert.Equal("Magazyn klienta", updatedFirstObject.Tag);
        Assert.Equal("Do wysyłki (magazyn klienta)", updatedFirstObject.Status);
        Assert.Equal("Komplet wieszakow - strefa A", newSecondObject.Name);
        Assert.NotEqual(firstObject.ObjectId, newSecondObject.ObjectId);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var persistedObjects = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId)
            .OrderBy(x => x.Sequence)
            .ToListAsync();

        Assert.Equal(2, persistedObjects.Count);
        Assert.Equal("Regał biały 1 poprawiony", persistedObjects[0].Name);
        Assert.Equal("Magazyn klienta", persistedObjects[0].Tag);
        Assert.Equal("Do wysyłki (magazyn klienta)", persistedObjects[0].Status);
        Assert.Equal(0, persistedObjects[0].Sequence);
        Assert.Equal("Komplet wieszakow - strefa A", persistedObjects[1].Name);
        Assert.Equal(1, persistedObjects[1].Sequence);
    }


    [Fact]
    public async Task Coordinator_can_save_client_warehouse_objects_independently_from_stage2_crew_completion()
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
            phone = "+48 700 123 446",
            email = $"warehouseman_objects_independent_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Niezalezna 20",
            sapNumber = "SAP-WAREHOUSE-OBJECTS-INDEPENDENT-01",
            executionDate = "2026-12-18",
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
            warehouseTransportRequired = true,
            itemsToWarehouse = "2 regaly biale, lada",
            warehousemanId = warehouseman.WarehousemanId,
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, technicalUpdate.StatusCode);

        var firstSave = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new[]
            {
                new { name = "Regał biały 1" },
                new { name = "Lada" },
            });
        Assert.Equal(HttpStatusCode.OK, firstSave.StatusCode);
        var firstDetails = await firstSave.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(firstDetails);
        Assert.NotNull(firstDetails.StageData?.DataCollection?.WarehouseDeliveryObjects);
        Assert.Equal(2, firstDetails.StageData.DataCollection.WarehouseDeliveryObjects.Count);

        var firstObject = firstDetails.StageData.DataCollection.WarehouseDeliveryObjects[0];
        var secondSave = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new object[]
            {
                new
                {
                    objectId = firstObject.ObjectId,
                    name = "Regał biały 1 poprawiony",
                },
                new
                {
                    name = "Komplet wieszakow - strefa A",
                },
            });
        Assert.Equal(HttpStatusCode.OK, secondSave.StatusCode);

        var details = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.NotNull(details.StageData?.DataCollection?.CoordinatorCrew);
        Assert.False(details.StageData.DataCollection.CoordinatorCrew.Complete);
        Assert.Null(details.StageData.DataCollection.CoordinatorCrew.ForemanWorkerId);
        Assert.Empty(details.StageData.DataCollection.CoordinatorCrew.WorkerIds);
        Assert.NotNull(details.StageData.DataCollection.WarehouseDeliveryObjects);
        Assert.Equal(2, details.StageData.DataCollection.WarehouseDeliveryObjects.Count);

        var updatedFirstObject = details.StageData.DataCollection.WarehouseDeliveryObjects[0];
        var newSecondObject = details.StageData.DataCollection.WarehouseDeliveryObjects[1];
        Assert.Equal(firstObject.ObjectId, updatedFirstObject.ObjectId);
        Assert.Equal("Regał biały 1 poprawiony", updatedFirstObject.Name);
        Assert.Equal("Magazyn klienta", updatedFirstObject.Tag);
        Assert.Equal("Do wysyłki (magazyn klienta)", updatedFirstObject.Status);
        Assert.Equal("Komplet wieszakow - strefa A", newSecondObject.Name);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var persistedObjects = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId)
            .OrderBy(x => x.Sequence)
            .ToListAsync();

        Assert.Equal(2, persistedObjects.Count);
        Assert.Equal("Regał biały 1 poprawiony", persistedObjects[0].Name);
        Assert.Equal("Magazyn klienta", persistedObjects[0].Tag);
        Assert.Equal("Do wysyłki (magazyn klienta)", persistedObjects[0].Status);
        Assert.Equal(0, persistedObjects[0].Sequence);
        Assert.Equal("Komplet wieszakow - strefa A", persistedObjects[1].Name);
        Assert.Equal(1, persistedObjects[1].Sequence);
    }


    [Fact]
    public async Task Coordinator_details_expose_stage2_state_awaiting_warehouse_objects_when_transport_is_required_and_list_is_empty()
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
            phone = "+48 700 123 556",
            email = $"warehouseman_stage2_state_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Magazynowa 15",
            sapNumber = "SAP-STAGE2-WH-STATE-01",
            executionDate = "2026-03-12",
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
            warehouseTransportRequired = true,
            itemsToWarehouse = "2 regaly biale, lada",
            warehousemanId = warehouseman.WarehousemanId,
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var details = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.NotNull(details.StageData?.DataCollection?.CoordinatorStage2);
        Assert.Equal("AwaitingWarehouseObjects", details.StageData.DataCollection.CoordinatorStage2.State);
        Assert.True(details.StageData.DataCollection.CoordinatorStage2.WarehouseObjectsRequired);
        Assert.False(details.StageData.DataCollection.CoordinatorStage2.WarehouseObjectsSatisfied);
        Assert.False(details.StageData.DataCollection.CoordinatorStage2.Complete);
    }


    [Fact]
    public async Task Specialist_disabling_client_warehouse_transport_clears_persisted_warehouse_objects()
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
            phone = "+48 700 123 557",
            email = $"warehouseman_stage2_clear_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Magazynowa 16",
            sapNumber = "SAP-STAGE2-WH-CLEAR-01",
            executionDate = "2026-03-13",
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
            warehouseTransportRequired = true,
            itemsToWarehouse = "2 regaly biale, lada",
            warehousemanId = warehouseman.WarehousemanId,
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var firstSave = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new[]
            {
                new { name = "Regał biały 1" },
                new { name = "Lada" },
            });
        Assert.Equal(HttpStatusCode.OK, firstSave.StatusCode);

        var disableTransport = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
            warehouseTransportRequired = false,
            additionalInformation = "Transport juz niepotrzebny",
        });
        Assert.Equal(HttpStatusCode.OK, disableTransport.StatusCode);

        var details = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.NotNull(details.StageData?.DataCollection);
        Assert.False(details.StageData.DataCollection.SpecialistTechnical.WarehouseTransportRequired);
        Assert.NotNull(details.StageData.DataCollection.WarehouseDeliveryObjects);
        Assert.Empty(details.StageData.DataCollection.WarehouseDeliveryObjects);
        Assert.NotNull(details.StageData.DataCollection.CoordinatorStage2);
        Assert.False(details.StageData.DataCollection.CoordinatorStage2.WarehouseObjectsRequired);
        Assert.True(details.StageData.DataCollection.CoordinatorStage2.WarehouseObjectsSatisfied);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var persistedObjects = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId)
            .ToListAsync();

        Assert.Empty(persistedObjects);
    }


}


