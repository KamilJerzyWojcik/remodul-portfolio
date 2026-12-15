using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Planning_calendar_filters_rows_by_requested_window_and_actor_tenant_scope()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var outsiderToken = await Login(seeded.OutsiderCoordinatorLogin, "HASLO8");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var outsiderClient = CreateAuthedClient(outsiderToken);

        var inWindowOrder = await CreatePlanningOrder(
            specialistClient,
            seeded,
            location: "Warszawa, ul. Okienna 11",
            sapNumber: $"SAP-CALENDAR-IN-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate: "2026-03-11");

        var outOfWindowOrder = await CreatePlanningOrder(
            specialistClient,
            seeded,
            location: "Warszawa, ul. Okienna 44",
            sapNumber: $"SAP-CALENDAR-OUT-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate: "2026-04-05");

        var response = await coordinatorClient.GetAsync("/api/orders-v2/planning/calendar?from=2026-03-10&to=2026-03-12");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var rows = await response.Content.ReadFromJsonAsync<List<OrderV2PlanningCalendarItemResponse>>();
        Assert.NotNull(rows);

        var row = Assert.Single(rows);
        Assert.Equal(inWindowOrder.OrderId, row.OrderId);
        Assert.DoesNotContain(rows, item => item.OrderId == outOfWindowOrder.OrderId);

        var outsiderResponse = await outsiderClient.GetAsync("/api/orders-v2/planning/calendar?from=2026-03-10&to=2026-03-12");
        Assert.Equal(HttpStatusCode.OK, outsiderResponse.StatusCode);
        var outsiderRows = await outsiderResponse.Content.ReadFromJsonAsync<List<OrderV2PlanningCalendarItemResponse>>();
        Assert.NotNull(outsiderRows);
        Assert.Empty(outsiderRows);
    }

    [Fact]
    public async Task Coordinator_board_builds_foreman_and_unassigned_lanes_from_real_history()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 0);
        await SetClock("2026-03-09");

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var assignedOrder = await CreatePlanningOrder(
            specialistClient,
            seeded,
            location: "Warszawa, ul. Brygadzisty 4",
            sapNumber: $"SAP-BOARD-FOREMAN-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate: "2026-03-09");
        await CompleteSpecialistPlanningStage(specialistClient, assignedOrder.OrderId);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Brygadzista",
            phone = "+48 600 111 222",
            email = $"planner_foreman_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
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

        var delegatedOrder = await CreatePlanningOrder(
            specialistClient,
            seeded,
            location: "Lodz, ul. Delegowana 8",
            sapNumber: $"SAP-BOARD-DELEGATED-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate: "2026-03-10");

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{delegatedOrder.OrderId}/subcontractor-assignment",
            new { subcontractorId = seeded.SubcontractorId });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        var response = await coordinatorClient.GetAsync("/api/orders-v2/planning/coordinator-board?from=2026-03-09&days=14");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var rows = await response.Content.ReadFromJsonAsync<List<OrderV2CoordinatorPlannerItemResponse>>();
        Assert.NotNull(rows);

        var foremanLane = Assert.Single(rows, x => x.OrderId == assignedOrder.OrderId);
        Assert.Equal("foreman", foremanLane.LaneKind);
        Assert.Equal("Jan Brygadzista", foremanLane.LanePrimaryLabel);
        Assert.Equal("Wlasna ekipa", foremanLane.LaneSecondaryLabel);
        Assert.True(foremanLane.IsToday);

        var delegatedLane = Assert.Single(rows, x => x.OrderId == delegatedOrder.OrderId);
        Assert.Equal("unassigned", delegatedLane.LaneKind);
        Assert.Equal("Nieprzypisane", delegatedLane.LanePrimaryLabel);
        Assert.Equal("Podwykonawca Piotr", delegatedLane.LaneSecondaryLabel);
        Assert.Equal("MissingDetails", delegatedLane.PlannerBadge);
    }


    [Fact]
    public async Task Coordinator_cro_board_lists_orders_with_gas_collection_and_sums_confirmed_and_measured_quantities()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 0);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var measuredOrder = await CreatePlanningOrder(
            specialistClient,
            seeded,
            location: "Warszawa, ul. Gazowa 11",
            sapNumber: $"SAP-CRO-MEASURED-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate: "2026-03-11");
        await CompleteSpecialistPlanningStage(specialistClient, measuredOrder.OrderId);
        await ConfigureCoordinatorCrew(coordinatorClient, subcontractorClient, seeded, measuredOrder.OrderId, "4100", collectGasForCro: true);
        await StartExecution(coordinatorClient, measuredOrder.OrderId);
        await UnlockDuringStep(coordinatorClient, subcontractorClient, measuredOrder.OrderId);
        await SubmitMeasuredCroGas(subcontractorClient, measuredOrder.OrderId, "12.5");

        var deferredOrder = await CreatePlanningOrder(
            specialistClient,
            seeded,
            location: "Lodz, ul. Gazowa 19",
            sapNumber: $"SAP-CRO-DEFERRED-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate: "2026-03-12");
        await CompleteSpecialistPlanningStage(specialistClient, deferredOrder.OrderId);
        await ConfigureCoordinatorCrew(coordinatorClient, subcontractorClient, seeded, deferredOrder.OrderId, "4300", collectGasForCro: true);
        await StartExecution(coordinatorClient, deferredOrder.OrderId);
        await UnlockDuringStep(coordinatorClient, subcontractorClient, deferredOrder.OrderId);
        await SubmitDeferredCroGas(subcontractorClient, deferredOrder.OrderId);
        await ConfirmCoordinatorCroGas(coordinatorClient, deferredOrder.OrderId, "7.25");

        var ignoredOrder = await CreatePlanningOrder(
            specialistClient,
            seeded,
            location: "Poznan, ul. Bez CRO 4",
            sapNumber: $"SAP-CRO-IGNORED-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate: "2026-03-12");
        await CompleteSpecialistPlanningStage(specialistClient, ignoredOrder.OrderId);
        await ConfigureCoordinatorCrew(coordinatorClient, subcontractorClient, seeded, ignoredOrder.OrderId, "3800", collectGasForCro: false);

        var response = await coordinatorClient.GetAsync("/api/orders-v2/planning/coordinator-cro?from=2026-03-10&to=2026-03-13");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<OrderV2CoordinatorCroBoardResponse>();
        Assert.NotNull(payload);
        Assert.Equal("19.75", payload.Summary.TotalKg);
        Assert.Equal(2, payload.Rows.Count);

        var measuredRow = Assert.Single(payload.Rows, row => row.OrderId == measuredOrder.OrderId);
        Assert.Equal("measured", measuredRow.Status);
        Assert.Equal("12.5", measuredRow.QuantityKg);
        Assert.Equal("Warszawa, ul. Gazowa 11", measuredRow.LocationLabel);

        var confirmedRow = Assert.Single(payload.Rows, row => row.OrderId == deferredOrder.OrderId);
        Assert.Equal("confirmed_by_coordinator", confirmedRow.Status);
        Assert.Equal("7.25", confirmedRow.QuantityKg);

        Assert.DoesNotContain(payload.Rows, row => row.OrderId == ignoredOrder.OrderId);
    }

    [Fact]
    public async Task Coordinator_cro_board_stops_showing_measured_row_after_foreman_clears_cro_data()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 0);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var order = await CreatePlanningOrder(
            specialistClient,
            seeded,
            location: "Warszawa, ul. Czyszczona 11",
            sapNumber: $"SAP-CRO-CLEAR-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate: "2026-03-11");
        await CompleteSpecialistPlanningStage(specialistClient, order.OrderId);
        await ConfigureCoordinatorCrew(coordinatorClient, subcontractorClient, seeded, order.OrderId, "4100", collectGasForCro: true);
        await StartExecution(coordinatorClient, order.OrderId);
        await UnlockDuringStep(coordinatorClient, subcontractorClient, order.OrderId);
        await SubmitMeasuredCroGas(subcontractorClient, order.OrderId, "12.5");

        var clearResponse = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/during/cro/clear",
            new
            {
                mutationId = $"mut-cro-clear-board-{Guid.NewGuid():N}",
            });
        if (clearResponse.StatusCode != HttpStatusCode.OK)
        {
            var clearPayload = await clearResponse.Content.ReadAsStringAsync();
            Assert.Fail($"Expected success but got {(int)clearResponse.StatusCode}: {clearPayload}");
        }

        var response = await coordinatorClient.GetAsync("/api/orders-v2/planning/coordinator-cro?from=2026-03-10&to=2026-03-13");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<OrderV2CoordinatorCroBoardResponse>();
        Assert.NotNull(payload);
        var row = Assert.Single(payload.Rows, row => row.OrderId == order.OrderId);
        Assert.Equal("deferred_to_coordinator", row.Status);
        Assert.Null(row.QuantityKg);
    }

    [Fact]
    public async Task Coordinator_confirmed_cro_gas_photos_expose_servable_preview_urls()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 0);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var order = await CreatePlanningOrder(
            specialistClient,
            seeded,
            location: "Warszawa, ul. Podglad CRO 5",
            sapNumber: $"SAP-CRO-PREVIEW-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate: "2026-03-11");
        await CompleteSpecialistPlanningStage(specialistClient, order.OrderId);
        await ConfigureCoordinatorCrew(coordinatorClient, subcontractorClient, seeded, order.OrderId, "4100", collectGasForCro: true);
        await StartExecution(coordinatorClient, order.OrderId);
        await UnlockDuringStep(coordinatorClient, subcontractorClient, order.OrderId);
        await SubmitDeferredCroGas(subcontractorClient, order.OrderId);
        await ConfirmCoordinatorCroGas(coordinatorClient, order.OrderId, "7.25");

        var workflow = await coordinatorClient.GetFromJsonAsync<JsonObject>(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        var croPhotos = workflow!["croGas"]?.AsObject()?["photos"]?.AsObject();
        Assert.NotNull(croPhotos);

        var nameplatePreviewUrl = croPhotos!["nameplate"]?.AsObject()?["previewUrl"]?.GetValue<string>();
        var scalePreviewUrl = croPhotos["scaleWithCylinder"]?.AsObject()?["previewUrl"]?.GetValue<string>();
        Assert.Equal(
            $"/api/orders-v2/orders/{order.OrderId}/work-documentation/cro-gas/nameplate/preview",
            nameplatePreviewUrl);
        Assert.Equal(
            $"/api/orders-v2/orders/{order.OrderId}/work-documentation/cro-gas/scaleWithCylinder/preview",
            scalePreviewUrl);

        var nameplatePreview = await coordinatorClient.GetAsync(nameplatePreviewUrl);
        Assert.Equal(HttpStatusCode.OK, nameplatePreview.StatusCode);
        Assert.Equal("image/jpeg", nameplatePreview.Content.Headers.ContentType?.MediaType);
        Assert.Equal(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10 }, await nameplatePreview.Content.ReadAsByteArrayAsync());

        var scalePreview = await coordinatorClient.GetAsync(scalePreviewUrl);
        Assert.Equal(HttpStatusCode.OK, scalePreview.StatusCode);
        Assert.Equal("image/jpeg", scalePreview.Content.Headers.ContentType?.MediaType);
        Assert.Equal(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10 }, await scalePreview.Content.ReadAsByteArrayAsync());
    }

    private async Task ConfigureCoordinatorCrew(
        HttpClient coordinatorClient,
        HttpClient subcontractorClient,
        SeededOrdersV2Fixture seeded,
        Guid orderId,
        string estimatedAmount,
        bool collectGasForCro)
    {
        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = $"CRO-{Guid.NewGuid():N}"[..6],
            phone = "+48 600 111 222",
            email = $"cro_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(worker);

        var saveCrew = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount,
                collectGasForCro,
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, saveCrew.StatusCode);

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new { subcontractorId = seeded.SubcontractorId });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        await CompleteDelegatedSubcontractorCrew(orderId, seeded, subcontractorClient);
    }

    private static async Task StartExecution(HttpClient coordinatorClient, Guid orderId)
    {
        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);
    }

    private static async Task UnlockDuringStep(HttpClient coordinatorClient, HttpClient subcontractorClient, Guid orderId)
    {
        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(subcontractorClient, orderId, "before", $"before-cro-1-{Guid.NewGuid():N}"),
            await UploadCompletedForemanMedia(subcontractorClient, orderId, "before", $"before-cro-2-{Guid.NewGuid():N}"),
            await UploadCompletedForemanMedia(subcontractorClient, orderId, "before", $"before-cro-3-{Guid.NewGuid():N}"),
        };

        var beforeSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: $"mut-before-submit-cro-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Koordynator odblokowuje krok W_TRAKCIE dla CRO",
                mutationId = $"mut-before-approved-cro-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);
    }

    private static async Task SubmitMeasuredCroGas(HttpClient subcontractorClient, Guid orderId, string quantityKg)
    {
        var duringObject = await CreateDuringObjectSnapshot(subcontractorClient, orderId, "cro-obj-measured");
        var nameplatePhoto = await UploadCompletedForemanMedia(
            subcontractorClient,
            orderId,
            "during_cro",
            $"cro-nameplate-{Guid.NewGuid():N}",
            shotKey: "nameplate");
        var scalePhoto = await UploadCompletedForemanMedia(
            subcontractorClient,
            orderId,
            "during_cro",
            $"cro-scale-{Guid.NewGuid():N}",
            shotKey: "scale_with_cylinder");

        var completeDuring = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [duringObject],
                new
                {
                    mode = "measured",
                    quantityKg,
                    nameplate = new
                    {
                        clientPhotoId = nameplatePhoto.ClientMediaId,
                        mediaId = nameplatePhoto.MediaId,
                    },
                    scaleWithCylinder = new
                    {
                        clientPhotoId = scalePhoto.ClientMediaId,
                        mediaId = scalePhoto.MediaId,
                    },
                },
                mutationId: $"mut-cro-measured-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);
    }

    private static async Task SubmitDeferredCroGas(HttpClient subcontractorClient, Guid orderId)
    {
        var duringObject = await CreateDuringObjectSnapshot(subcontractorClient, orderId, "cro-obj-deferred");
        var completeDuring = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [duringObject],
                new
                {
                    mode = "deferred_to_coordinator",
                    quantityKg = (string?)null,
                },
                mutationId: $"mut-cro-deferred-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);
    }

    private static async Task ConfirmCoordinatorCroGas(HttpClient coordinatorClient, Guid orderId, string quantityKg)
    {
        using var multipart = new MultipartFormDataContent();
        multipart.Add(new StringContent(quantityKg), "quantityKg");

        using var nameplate = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        using var scale = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        nameplate.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/jpeg");
        scale.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/jpeg");
        multipart.Add(nameplate, "nameplateFile", "nameplate.jpg");
        multipart.Add(scale, "scaleWithCylinderFile", "scale.jpg");

        var response = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/work-documentation/cro-gas/confirm", multipart);
        if (response.StatusCode != HttpStatusCode.OK && response.StatusCode != HttpStatusCode.NoContent)
        {
            var payload = await response.Content.ReadAsStringAsync();
            Assert.Fail($"Expected success but got {(int)response.StatusCode}: {payload}");
        }
    }

    private static async Task<DuringObjectSnapshotPayload> CreateDuringObjectSnapshot(HttpClient subcontractorClient, Guid orderId, string objectId)
    {
        var objectCreate = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name = $"Obiekt {objectId}",
                mutationId = $"mut-object-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, objectCreate.StatusCode);

        var frontPhoto = await UploadCompletedForemanMedia(subcontractorClient, orderId, "during", $"front-{Guid.NewGuid():N}", objectId, "front");
        var leftPhoto = await UploadCompletedForemanMedia(subcontractorClient, orderId, "during", $"left-{Guid.NewGuid():N}", objectId, "left");
        var rightPhoto = await UploadCompletedForemanMedia(subcontractorClient, orderId, "during", $"right-{Guid.NewGuid():N}", objectId, "right");
        var backPhoto = await UploadCompletedForemanMedia(subcontractorClient, orderId, "during", $"back-{Guid.NewGuid():N}", objectId, "back");

        foreach (var item in new[]
                 {
                     (ShotKey: "front", Photo: frontPhoto),
                     (ShotKey: "left", Photo: leftPhoto),
                     (ShotKey: "right", Photo: rightPhoto),
                     (ShotKey: "back", Photo: backPhoto),
                 })
        {
            var shotSubmit = await subcontractorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects/{objectId}/shots/{item.ShotKey}",
                new
                {
                    clientPhotoId = item.Photo.ClientMediaId,
                    mediaId = item.Photo.MediaId,
                    mutationId = $"mut-shot-{item.ShotKey}-{Guid.NewGuid():N}",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
        }

        return new DuringObjectSnapshotPayload(
            objectId,
            new DuringPhotoRefPayload(frontPhoto.ClientMediaId, frontPhoto.MediaId),
            new DuringPhotoRefPayload(leftPhoto.ClientMediaId, leftPhoto.MediaId),
            new DuringPhotoRefPayload(rightPhoto.ClientMediaId, rightPhoto.MediaId),
            new DuringPhotoRefPayload(backPhoto.ClientMediaId, backPhoto.MediaId));
    }

    private async Task<OrderV2StateResponse> CreatePlanningOrder(
        HttpClient specialistClient,
        SeededOrdersV2Fixture seeded,
        string location,
        string sapNumber,
        string executionDate)
    {
        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location,
            sapNumber,
            executionDate,
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        return created;
    }

    private static async Task CompleteSpecialistPlanningStage(HttpClient specialistClient, Guid orderId)
    {
        var updateTechnical = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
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
                additionalInformation = "Planner fixture",
            });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/CompleteTechnicalDataBefore72h",
            content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);
    }
}
