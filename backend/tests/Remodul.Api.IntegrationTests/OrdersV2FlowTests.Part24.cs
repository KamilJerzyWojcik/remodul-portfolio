using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Pwa_foreman_tasks_list_and_detail_return_only_in_progress_orders_for_current_foreman()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var workerClient = CreateAuthedClient(workerToken);

        var secondWorker = await SeedWorkerActor(
            seeded.ContractorOwnerLogin,
            "pwa_foreman_worker",
            "Ola",
            "Monter",
            "+48 700 222 333",
            "HASLO9");

        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);

        async Task<OrderV2StateResponse> CreateReadyOrder(string location, string sapNumber)
        {
            var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
            {
                orderType = "Demontaz",
                executorCompanyId = seeded.ContractorTenantId,
                partnerId = seeded.PartnerId,
                location,
                sapNumber,
                executionDate = "2026-03-17",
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

            return created;
        }

        async Task AssignCrew(Guid orderId, Guid currentForemanWorkerId, IReadOnlyList<Guid> workerIds, bool startExecution)
        {
            var assignCrew = await coordinatorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
                new
                {
                    estimatedAmount = "2500",
                    foremanWorkerId = currentForemanWorkerId,
                    workerIds,
                });
            Assert.Equal(HttpStatusCode.OK, assignCrew.StatusCode);

            if (!startExecution)
                return;

            var startExecutionResponse = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/StartExecution", content: null);
            Assert.Equal(HttpStatusCode.OK, startExecutionResponse.StatusCode);
        }

        var visibleOrder = await CreateReadyOrder("Warszawa, ul. Prosta 1", "SAP-PWA-FOREMAN-01");
        await AssignCrew(visibleOrder.OrderId, foremanWorkerId, [foremanWorkerId, secondWorker.WorkerId], startExecution: true);

        var sameForemanButNotStarted = await CreateReadyOrder("Warszawa, ul. Prosta 2", "SAP-PWA-FOREMAN-02");
        await AssignCrew(sameForemanButNotStarted.OrderId, foremanWorkerId, [foremanWorkerId], startExecution: false);

        var otherForemanStarted = await CreateReadyOrder("Warszawa, ul. Prosta 3", "SAP-PWA-FOREMAN-03");
        await AssignCrew(otherForemanStarted.OrderId, secondWorker.WorkerId, [secondWorker.WorkerId], startExecution: true);

        var listResponse = await workerClient.GetAsync("/api/pwa/foreman/tasks");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var listJson = await listResponse.Content.ReadAsStringAsync();
        var rows = JsonSerializer.Deserialize<List<ForemanPwaTaskListItemResponse>>(listJson, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(rows);

        var row = Assert.Single(rows);
        Assert.Equal(visibleOrder.OrderId, row.OrderId);
        Assert.Equal(visibleOrder.OrderNumber, row.OrderNumber);
        Assert.Equal("Demontaz", row.OrderType);
        Assert.Equal("2026-03-17", row.ExecutionDate);
        Assert.Equal("Warszawa, ul. Prosta 1", row.Location);

        using (var listDocument = JsonDocument.Parse(listJson))
        {
            var firstItem = listDocument.RootElement.EnumerateArray().Single();
            var propertyNames = firstItem.EnumerateObject().Select(x => x.Name).OrderBy(x => x).ToArray();
            Assert.Equal(["executionDate", "location", "orderId", "orderNumber", "orderType"], propertyNames);
        }

        var detailResponse = await workerClient.GetAsync($"/api/pwa/foreman/tasks/{visibleOrder.OrderId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);
        var detailJson = await detailResponse.Content.ReadAsStringAsync();
        var detail = JsonSerializer.Deserialize<ForemanPwaTaskDetailResponse>(detailJson, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(detail);
        Assert.Equal(visibleOrder.OrderId, detail.OrderId);
        Assert.Equal(visibleOrder.OrderNumber, detail.OrderNumber);
        Assert.Equal("Demontaz", detail.OrderType);
        Assert.Equal("2026-03-17", detail.ExecutionDate);
        Assert.Equal("Warszawa, ul. Prosta 1", detail.Location);
        Assert.Equal("Anna Partner", detail.PartnerName);
        Assert.Equal("+48 700 300 201", detail.PartnerPhone);

        using (var detailDocument = JsonDocument.Parse(detailJson))
        {
            var propertyNames = detailDocument.RootElement.EnumerateObject().Select(x => x.Name).OrderBy(x => x).ToArray();
            Assert.Equal(["executionDate", "location", "orderId", "orderNumber", "orderType", "partnerName", "partnerPhone"], propertyNames);
        }
    }

    [Fact]
    public async Task Pwa_foreman_task_detail_stays_visible_after_k1_submit_waiting_for_coordinator_decision()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var workerClient = CreateAuthedClient(workerToken);

        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);
        var order = await CreateOwnCrewExecutionOrderForPwaForeman(
            seeded,
            specialistClient,
            coordinatorClient,
            foremanWorkerId,
            "Warszawa, ul. K1 PWA 14",
            "SAP-PWA-FOREMAN-K1");

        var beforePhotos = await Task.WhenAll(
            UploadCompletedForemanMedia(workerClient, order.OrderId, "before", $"pwa-before-{Guid.NewGuid():N}"),
            UploadCompletedForemanMedia(workerClient, order.OrderId, "before", $"pwa-before-{Guid.NewGuid():N}"),
            UploadCompletedForemanMedia(workerClient, order.OrderId, "before", $"pwa-before-{Guid.NewGuid():N}"));

        var submit = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, $"pwa-before-submit-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var detailResponse = await workerClient.GetAsync($"/api/pwa/foreman/tasks/{order.OrderId}");
        Assert.Equal(HttpStatusCode.OK, detailResponse.StatusCode);

        var detail = JsonSerializer.Deserialize<ForemanPwaTaskDetailResponse>(
            await detailResponse.Content.ReadAsStringAsync(),
            new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(detail);
        Assert.Equal(order.OrderId, detail.OrderId);
    }

    [Fact]
    public async Task Pwa_foreman_tasks_hide_list_and_detail_from_worker_who_is_not_the_foreman()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var secondWorker = await SeedWorkerActor(
            seeded.ContractorOwnerLogin,
            "pwa_member_worker",
            "Ola",
            "Monter",
            "+48 700 222 444",
            "HASLO9");

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Cicha 9",
            sapNumber = "SAP-PWA-FOREMAN-04",
            executionDate = "2026-03-18",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        Assert.Equal(HttpStatusCode.OK, (await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null)).StatusCode);
        Assert.Equal(
            HttpStatusCode.OK,
            (await specialistClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
                new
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
                })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null)).StatusCode);

        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);
        Assert.Equal(
            HttpStatusCode.OK,
            (await coordinatorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
                new
                {
                    estimatedAmount = "2600",
                    foremanWorkerId,
                    workerIds = new[] { foremanWorkerId, secondWorker.WorkerId },
                })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null)).StatusCode);

        var nonForemanToken = await Login(secondWorker.Login, secondWorker.Password);
        using var nonForemanClient = CreateAuthedClient(nonForemanToken);

        var listResponse = await nonForemanClient.GetAsync("/api/pwa/foreman/tasks");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var rows = JsonSerializer.Deserialize<List<ForemanPwaTaskListItemResponse>>(
            await listResponse.Content.ReadAsStringAsync(),
            new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(rows);
        Assert.Empty(rows);

        var detailResponse = await nonForemanClient.GetAsync($"/api/pwa/foreman/tasks/{created.OrderId}");
        Assert.Equal(HttpStatusCode.Forbidden, detailResponse.StatusCode);
        var detailError = await detailResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(detailError);
        Assert.Equal("TENANT_SCOPE_VIOLATION", detailError.Code);
    }

    [Fact]
    public async Task Pwa_foreman_tasks_hide_completed_foreman_workflow_from_active_list_and_detail()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var workerClient = CreateAuthedClient(workerToken);

        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Zamknieta 7",
            sapNumber = "SAP-PWA-FOREMAN-DONE-01",
            executionDate = "2026-03-19",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        Assert.Equal(HttpStatusCode.OK, (await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null)).StatusCode);
        Assert.Equal(
            HttpStatusCode.OK,
            (await specialistClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
                new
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
                })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null)).StatusCode);
        Assert.Equal(
            HttpStatusCode.OK,
            (await coordinatorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
                new
                {
                    estimatedAmount = "2500",
                    foremanWorkerId,
                    workerIds = new[] { foremanWorkerId },
                })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null)).StatusCode);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var workflowState = await db.Set<OrderV2ForemanWorkflowStateEntity>()
                .SingleAsync(x => x.OrderId == created.OrderId);

            workflowState.CurrentStep = "done";
            workflowState.AfterStatus = "confirmed";
            workflowState.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync();
        }

        var listResponse = await workerClient.GetAsync("/api/pwa/foreman/tasks");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var rows = JsonSerializer.Deserialize<List<ForemanPwaTaskListItemResponse>>(
            await listResponse.Content.ReadAsStringAsync(),
            new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(rows);
        Assert.Empty(rows);

        var detailResponse = await workerClient.GetAsync($"/api/pwa/foreman/tasks/{created.OrderId}");
        Assert.Equal(HttpStatusCode.Forbidden, detailResponse.StatusCode);
        var detailError = await detailResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(detailError);
        Assert.Equal("TENANT_SCOPE_VIOLATION", detailError.Code);
    }

    [Fact]
    public async Task Pwa_partner_tasks_list_groups_current_partner_active_and_completed_orders()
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

        var otherPartnerId = Guid.NewGuid();
        var otherPartnerLogin = $"partner_other_{Guid.NewGuid():N}@example.com";
        const string otherPartnerPassword = "HASLO-PARTNER-OTHER";
        var seedOtherPartner = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            ordersV2Partners = new object[]
            {
                new
                {
                    id = otherPartnerId,
                    clientLogin = seeded.ClientOwnerLogin,
                    firstName = "Olga",
                    lastName = "Partner",
                    phone = "+48 700 300 288",
                    email = otherPartnerLogin,
                    password = otherPartnerPassword,
                    isActive = true,
                },
            },
        });
        Assert.Equal(HttpStatusCode.NoContent, seedOtherPartner.StatusCode);

        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);

        async Task<OrderV2StateResponse> CreateReadyOrder(Guid partnerId, string location, string sapNumber, string executionDate)
        {
            var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
            {
                orderType = "Demontaz",
                executorCompanyId = seeded.ContractorTenantId,
                partnerId,
                location,
                sapNumber,
                executionDate,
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

            return created;
        }

        async Task AssignCrew(Guid orderId, bool startExecution)
        {
            var assignCrew = await coordinatorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
                new
                {
                    estimatedAmount = "2500",
                    foremanWorkerId,
                    workerIds = new[] { foremanWorkerId },
                });
            Assert.Equal(HttpStatusCode.OK, assignCrew.StatusCode);

            if (!startExecution)
                return;

            var startExecutionResponse = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/StartExecution", content: null);
            Assert.Equal(HttpStatusCode.OK, startExecutionResponse.StatusCode);
        }

        var modernizationProtocolApprovedOrder = await CreateReadyOrder(seeded.PartnerId, "Warszawa, ul. Partnera 20", "SAP-PWA-PARTNER-20", "2026-03-20");
        await AssignCrew(modernizationProtocolApprovedOrder.OrderId, startExecution: true);
        await SeedK3AfterApproval(modernizationProtocolApprovedOrder.OrderId, "approved");
        await ApproveFinalGeneratedWorkDocumentationForSigning(coordinatorClient, modernizationProtocolApprovedOrder.OrderId);
        await ApproveModernizationProtocolForExecution(coordinatorClient, partnerClient, modernizationProtocolApprovedOrder.OrderId);

        var waitingForModernizationProtocolOrder = await CreateReadyOrder(seeded.PartnerId, "Warszawa, ul. Partnera 15", "SAP-PWA-PARTNER-15", "2026-03-19");
        await AssignCrew(waitingForModernizationProtocolOrder.OrderId, startExecution: true);
        await SeedK3AfterApproval(waitingForModernizationProtocolOrder.OrderId, "approved");

        var earlierOwnOrder = await CreateReadyOrder(seeded.PartnerId, "Warszawa, ul. Partnera 10", "SAP-PWA-PARTNER-10", "2026-03-17");
        await AssignCrew(earlierOwnOrder.OrderId, startExecution: true);

        var notStartedOrder = await CreateReadyOrder(seeded.PartnerId, "Warszawa, ul. Partnera 30", "SAP-PWA-PARTNER-30", "2026-03-18");
        await AssignCrew(notStartedOrder.OrderId, startExecution: false);

        var otherPartnerOrder = await CreateReadyOrder(otherPartnerId, "Warszawa, ul. Innego 44", "SAP-PWA-PARTNER-OTHER", "2026-03-19");
        await AssignCrew(otherPartnerOrder.OrderId, startExecution: true);

        var listResponse = await partnerClient.GetAsync("/api/pwa/partner/tasks");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var listJson = await listResponse.Content.ReadAsStringAsync();
        var buckets = JsonSerializer.Deserialize<PartnerPwaTasksListResponse>(listJson, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(buckets);

        Assert.Equal(2, buckets.Active.Count);
        Assert.Contains(buckets.Active, row =>
            row.OrderId == earlierOwnOrder.OrderId
            && row.OrderNumber == earlierOwnOrder.OrderNumber
            && row.Address == "Warszawa, ul. Partnera 10"
            && row.ListStatus == "active"
            && row.CompletedAt is null);
        Assert.Contains(buckets.Active, row =>
            row.OrderId == waitingForModernizationProtocolOrder.OrderId
            && row.OrderNumber == waitingForModernizationProtocolOrder.OrderNumber
            && row.Address == "Warszawa, ul. Partnera 15"
            && row.ListStatus == "active"
            && row.CompletedAt is null);

        var completedRow = Assert.Single(buckets.Completed);
        Assert.Equal(modernizationProtocolApprovedOrder.OrderId, completedRow.OrderId);
        Assert.Equal(modernizationProtocolApprovedOrder.OrderNumber, completedRow.OrderNumber);
        Assert.Equal("Warszawa, ul. Partnera 20", completedRow.Address);
        Assert.Equal("completed", completedRow.ListStatus);
        Assert.False(string.IsNullOrWhiteSpace(completedRow.CompletedAt));
        Assert.DoesNotContain(buckets.Active, row => row.OrderId == modernizationProtocolApprovedOrder.OrderId);
        Assert.DoesNotContain(buckets.Active.Concat(buckets.Completed), row => row.OrderId == notStartedOrder.OrderId);
        Assert.DoesNotContain(buckets.Active.Concat(buckets.Completed), row => row.OrderId == otherPartnerOrder.OrderId);

        using (var listDocument = JsonDocument.Parse(listJson))
        {
            var rootPropertyNames = listDocument.RootElement.EnumerateObject().Select(x => x.Name).OrderBy(x => x).ToArray();
            Assert.Equal(["active", "completed"], rootPropertyNames);

            var firstItem = listDocument.RootElement.GetProperty("active").EnumerateArray().First();
            var propertyNames = firstItem.EnumerateObject().Select(x => x.Name).OrderBy(x => x).ToArray();
            Assert.Equal(["address", "completedAt", "listStatus", "orderId", "orderNumber"], propertyNames);
        }

        var otherPartnerToken = await Login(otherPartnerLogin, otherPartnerPassword);
        using var otherPartnerClient = CreateAuthedClient(otherPartnerToken);

        var otherPartnerListResponse = await otherPartnerClient.GetAsync("/api/pwa/partner/tasks");
        Assert.Equal(HttpStatusCode.OK, otherPartnerListResponse.StatusCode);
        var otherPartnerBuckets = await otherPartnerListResponse.Content.ReadFromJsonAsync<PartnerPwaTasksListResponse>(
            new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(otherPartnerBuckets);

        var otherPartnerRow = Assert.Single(otherPartnerBuckets.Active);
        Assert.Equal(otherPartnerOrder.OrderId, otherPartnerRow.OrderId);
        Assert.Equal("Warszawa, ul. Innego 44", otherPartnerRow.Address);
        Assert.Empty(otherPartnerBuckets.Completed);
    }

    [Fact]
    public async Task Pwa_partner_tasks_rejects_non_partner_orders_roles()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");

        foreach (var token in new[] { specialistToken, coordinatorToken, workerToken })
        {
            using var client = CreateAuthedClient(token);
            var response = await client.GetAsync("/api/pwa/partner/tasks");

            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
            var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
            Assert.NotNull(payload);
            Assert.Equal("PERMISSION_DENIED", payload.Code);
        }
    }

    private async Task<SeededWorkerActor> SeedWorkerActor(
        string contractorOwnerLogin,
        string loginPrefix,
        string firstName,
        string lastName,
        string phone,
        string password)
    {
        var login = $"{loginPrefix}_{Guid.NewGuid():N}@example.com";
        var workerId = Guid.NewGuid();

        var response = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new
                {
                    companyName = "Wykonawca Tenant",
                    login,
                    password,
                    role = "Contractor",
                    status = "Active",
                },
            },
            ordersV2Profiles = new object[]
            {
                new
                {
                    login,
                    ordersRole = "Pracownik",
                    tenantLogin = contractorOwnerLogin,
                },
            },
            ordersV2Workers = new object[]
            {
                new
                {
                    id = workerId,
                    contractorLogin = contractorOwnerLogin,
                    firstName,
                    lastName,
                    phone,
                    email = login,
                    isActive = true,
                },
            },
        });
        response.EnsureSuccessStatusCode();

        return new SeededWorkerActor(workerId, login, password);
    }

    private async Task<OrderV2StateResponse> CreateOwnCrewExecutionOrderForPwaForeman(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        Guid foremanWorkerId,
        string location,
        string sapNumber)
    {
        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location,
            sapNumber,
            executionDate = "2026-03-21",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        Assert.Equal(
            HttpStatusCode.OK,
            (await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null)).StatusCode);
        Assert.Equal(
            HttpStatusCode.OK,
            (await specialistClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
                new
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
                })).StatusCode);
        Assert.Equal(
            HttpStatusCode.OK,
            (await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null)).StatusCode);

        Assert.Equal(
            HttpStatusCode.OK,
            (await coordinatorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
                new
                {
                    estimatedAmount = "2500",
                    foremanWorkerId,
                    workerIds = new[] { foremanWorkerId },
                })).StatusCode);
        Assert.Equal(
            HttpStatusCode.OK,
            (await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null)).StatusCode);

        return created;
    }

    private async Task<Guid> ReadWorkerIdByEmail(string email)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        return await db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .Where(x => x.Email == email)
            .Select(x => x.Id)
            .SingleAsync();
    }

    private sealed record SeededWorkerActor(Guid WorkerId, string Login, string Password);
}
