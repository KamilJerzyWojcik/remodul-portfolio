using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Warehouse_delivery_object_catalog_requires_authentication_and_returns_full_default_list()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var anonymousResponse = await _fixture.Client.GetAsync("/api/orders-v2/warehouse-delivery-object-catalog");
        Assert.Equal(HttpStatusCode.Unauthorized, anonymousResponse.StatusCode);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var catalog = await specialistClient.GetFromJsonAsync<List<OrderV2WarehouseDeliveryObjectCatalogItemResponse>>(
            "/api/orders-v2/warehouse-delivery-object-catalog");

        Assert.NotNull(catalog);
        Assert.Equal(
            new[]
            {
                "Klimatyzacja",
                "Lodówka na alkohol",
                "Szafka na papierosy",
                "Agregat chłodniczy",
                "Roller grill",
                "Wizualizacja wewnętrzna",
                "Zamrażarka Aro",
                "Kontakt grill",
                "Wizualizacja zewnętrzna",
                "Piec",
                "Szafa mroźnicza 1D",
                "Instalacja chłodnicza",
                "Piec MCH",
                "Szafa mroźnicza 2D",
                "Mikrofalówka",
                "Regał chłodniczy z drzwiami",
                "Kawomat",
                "Regał chłodniczy bez drzwi",
                "Lodówka podblatowa",
                "Regały suche",
                "Chłodziarko - Zamrażarka",
                "Regał na pieczywo",
                "Boks kasowy",
                "Zamrażarka skrzyniowa",
            },
            catalog.Select(item => item.Name));
        Assert.All(catalog, item => Assert.Equal(1, item.DefaultQuantity));
    }

    [Fact]
    public async Task Specialist_technical_stage_persists_requested_warehouse_objects_in_details_and_coordinator_timeline()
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
            phone = "+48 700 123 450",
            email = $"warehouseman_requested_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Magazynowa Checklist 1",
            sapNumber = "SAP-WH-REQUESTED-01",
            executionDate = "2026-12-19",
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
            itemsToWarehouse = "Specjalista opisuje: regaly suche i kawomat",
            warehousemanId = warehouseman.WarehousemanId,
            warehouseRequestedObjects = new[]
            {
                new { name = " Regały suche ", quantity = 2 },
                new { name = "Regały suche", quantity = 1 },
                new { name = "Kawomat", quantity = 1 },
            },
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, technicalUpdate.StatusCode);

        var details = await specialistClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details?.StageData?.DataCollection?.SpecialistTechnical?.WarehouseRequestedObjects);
        Assert.Collection(
            details.StageData.DataCollection.SpecialistTechnical.WarehouseRequestedObjects,
            item =>
            {
                Assert.Equal("Regały suche", item.Name);
                Assert.Equal(3, item.Quantity);
            },
            item =>
            {
                Assert.Equal("Kawomat", item.Name);
                Assert.Equal(1, item.Quantity);
            });

        var timelineResponse = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, timelineResponse.StatusCode);
        var timelineJson = await timelineResponse.Content.ReadAsStringAsync();
        using var timelineDocument = JsonDocument.Parse(timelineJson);
        var requestedObjects = timelineDocument.RootElement
            .GetProperty("specialistSnapshot")
            .GetProperty("warehouseRequestedObjects")
            .EnumerateArray()
            .ToList();

        Assert.Equal(2, requestedObjects.Count);
        Assert.Equal("Regały suche", requestedObjects[0].GetProperty("name").GetString());
        Assert.Equal(3, requestedObjects[0].GetProperty("quantity").GetInt32());
        Assert.True(requestedObjects[0].GetProperty("transportToWarehouse").GetBoolean(),
            "Legacy payload without transportToWarehouse property should default to true for backward compat.");
        Assert.Equal("Kawomat", requestedObjects[1].GetProperty("name").GetString());
        Assert.True(requestedObjects[1].GetProperty("transportToWarehouse").GetBoolean());
    }

    [Fact]
    public async Task Specialist_technical_stage_is_complete_with_client_warehouse_transport_and_empty_transport_notes()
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
            phone = "+48 700 123 451",
            email = $"warehouseman_empty_notes_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Magazynowa Optional Notes 1",
            sapNumber = "SAP-WH-EMPTY-NOTES-01",
            executionDate = "2026-12-21",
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
            itemsToWarehouse = string.Empty,
            warehousemanId = warehouseman.WarehousemanId,
            warehouseRequestedObjects = new[]
            {
                new { name = "Regały suche", quantity = 1, transportToWarehouse = true },
            },
            additionalInformation = "Na miejscu bedzie kierownik lokalu",
        });
        Assert.Equal(HttpStatusCode.OK, technicalUpdate.StatusCode);

        var details = await technicalUpdate.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(details?.StageData?.DataCollection?.SpecialistTechnical);
        Assert.Equal("Gotowe72h", details.BusinessStatus);
        Assert.True(details.StageData.DataCollection.SpecialistTechnical.Complete);
        Assert.Equal(string.Empty, details.StageData.DataCollection.SpecialistTechnical.ItemsToWarehouse);
        Assert.Equal(warehouseman.WarehousemanId, details.StageData.DataCollection.SpecialistTechnical.WarehousemanId);
    }

    [Fact]
    public async Task Specialist_technical_stage_persists_explicit_transport_to_warehouse_flag_per_item()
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
            firstName = "Anna",
            lastName = "Odbierajaca",
            phone = "+48 700 555 666",
            email = $"warehouseman_transport_flag_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var warehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(warehouseman);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Mixed Transport 7",
            sapNumber = "SAP-WH-TRANSPORT-FLAG-01",
            executionDate = "2026-12-21",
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
            aggregatesLocation = "Dach",
            crewWorkLimitations = "08:00-16:00",
            itemsToTake = "Rury miedziane",
            warehouseTransportRequired = true,
            itemsToWarehouse = "Klimatyzacja idzie na magazyn, regaly do utylizacji",
            warehousemanId = warehouseman.WarehousemanId,
            warehouseRequestedObjects = new[]
            {
                new { name = "Klimatyzacja", quantity = 2, transportToWarehouse = true },
                new { name = "Regały suche", quantity = 3, transportToWarehouse = false },
            },
            additionalInformation = "Test mixed transport flag",
        });
        Assert.Equal(HttpStatusCode.OK, technicalUpdate.StatusCode);

        var timelineResponse = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, timelineResponse.StatusCode);
        var timelineJson = await timelineResponse.Content.ReadAsStringAsync();
        using var timelineDocument = JsonDocument.Parse(timelineJson);
        var requestedObjects = timelineDocument.RootElement
            .GetProperty("specialistSnapshot")
            .GetProperty("warehouseRequestedObjects")
            .EnumerateArray()
            .ToList();

        Assert.Equal(2, requestedObjects.Count);
        Assert.Equal("Klimatyzacja", requestedObjects[0].GetProperty("name").GetString());
        Assert.Equal(2, requestedObjects[0].GetProperty("quantity").GetInt32());
        Assert.True(requestedObjects[0].GetProperty("transportToWarehouse").GetBoolean());
        Assert.Equal("Regały suche", requestedObjects[1].GetProperty("name").GetString());
        Assert.Equal(3, requestedObjects[1].GetProperty("quantity").GetInt32());
        Assert.False(requestedObjects[1].GetProperty("transportToWarehouse").GetBoolean(),
            "Explicit transportToWarehouse=false should persist as disposal-only item.");
    }

    [Fact]
    public async Task Coordinator_warehouse_delivery_objects_persists_mixed_destinations_for_summary_and_foreman_workflow()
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

        Guid workerId;
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var worker = await db.Set<OrderV2WorkerEntity>().SingleAsync(x => x.Email == seeded.WorkerLogin);
            workerId = worker.Id;
        }

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Mieszana 2",
            sapNumber = "SAP-WH-MIXED-01",
            executionDate = "2026-12-21",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        await CompleteSpecialistTechnicalDataForExecution(specialistClient, created.OrderId);

        var saveObjects = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new object[]
            {
                new { name = "Klimatyzacja", quantity = 1, transportToWarehouse = true },
                new { name = "Regały suche", quantity = 2, transportToWarehouse = false },
            });
        Assert.Equal(HttpStatusCode.OK, saveObjects.StatusCode);
        var savedDetails = await saveObjects.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(savedDetails?.StageData?.DataCollection?.WarehouseDeliveryObjects);
        Assert.Equal(
            new[] { "Klimatyzacja", "Regały suche 1/2", "Regały suche 2/2" },
            savedDetails.StageData.DataCollection.WarehouseDeliveryObjects.Select(item => item.Name));
        Assert.Equal(
            new[] { true, false, false },
            savedDetails.StageData.DataCollection.WarehouseDeliveryObjects.Select(item => item.TransportToWarehouse));

        var timelineResponse = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, timelineResponse.StatusCode);
        using var timelineDocument = JsonDocument.Parse(await timelineResponse.Content.ReadAsStringAsync());
        var coordinatorObjects = timelineDocument.RootElement
            .GetProperty("coordinatorSnapshot")
            .GetProperty("warehouseDeliveryObjects")
            .EnumerateArray()
            .ToList();

        Assert.Equal(3, coordinatorObjects.Count);
        Assert.Equal("Klimatyzacja", coordinatorObjects[0].GetProperty("name").GetString());
        Assert.True(coordinatorObjects[0].GetProperty("transportToWarehouse").GetBoolean());
        Assert.Equal("Regały suche 1/2", coordinatorObjects[1].GetProperty("name").GetString());
        Assert.False(coordinatorObjects[1].GetProperty("transportToWarehouse").GetBoolean());
        Assert.Equal("Utylizacja", coordinatorObjects[1].GetProperty("tag").GetString());
        Assert.Equal("Do utylizacji", coordinatorObjects[1].GetProperty("status").GetString());

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2100",
                foremanWorkerId = workerId,
                workerIds = new[] { workerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var workflowResponse = await workerClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.Equal(HttpStatusCode.OK, workflowResponse.StatusCode);
        var workflow = await workflowResponse.Content.ReadFromJsonAsync<OrderV2ForemanWorkflowResponse>();
        Assert.NotNull(workflow?.DuringObjects);

        Assert.Equal(
            new[] { "Klimatyzacja", "Regały suche 1/2", "Regały suche 2/2" },
            workflow.DuringObjects.Select(item => item.Name));
        var disposalObject = workflow.DuringObjects.Single(item => item.Name == "Regały suche 1/2");
        Assert.False(disposalObject.IsClientWarehouse);
        Assert.Equal("Utylizacja", disposalObject.Tag);
        Assert.Equal("Do utylizacji", disposalObject.StatusLabel);
        Assert.Null(disposalObject.WarehouseReceiptSeries);
        Assert.NotNull(disposalObject.Shots);
    }

    [Fact]
    public async Task Coordinator_warehouse_delivery_objects_quantity_expands_duplicates_and_rejects_invalid_quantities()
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
            location = "Warszawa, ul. Magazynowa Ilosci 2",
            sapNumber = "SAP-WH-QUANTITY-01",
            executionDate = "2026-12-20",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var invalidZero = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new[] { new { name = "Regały suche", quantity = 0 } });
        Assert.Equal(HttpStatusCode.BadRequest, invalidZero.StatusCode);

        var invalidTooLarge = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new[] { new { name = "Regały suche", quantity = 51 } });
        Assert.Equal(HttpStatusCode.BadRequest, invalidTooLarge.StatusCode);

        var firstSave = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new[] { new { name = "Regały suche", quantity = 3 } });
        Assert.Equal(HttpStatusCode.OK, firstSave.StatusCode);
        var firstDetails = await firstSave.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(firstDetails?.StageData?.DataCollection?.WarehouseDeliveryObjects);
        Assert.Equal(
            new[] { "Regały suche 1/3", "Regały suche 2/3", "Regały suche 3/3" },
            firstDetails.StageData.DataCollection.WarehouseDeliveryObjects.Select(item => item.Name));

        var duplicateSave = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new[]
            {
                new { name = "Regały suche", quantity = 2 },
                new { name = " Regały suche ", quantity = 3 },
            });
        Assert.Equal(HttpStatusCode.OK, duplicateSave.StatusCode);
        var duplicateDetails = await duplicateSave.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(duplicateDetails?.StageData?.DataCollection?.WarehouseDeliveryObjects);
        Assert.Equal(5, duplicateDetails.StageData.DataCollection.WarehouseDeliveryObjects.Count);
        Assert.Equal("Regały suche 5/5", duplicateDetails.StageData.DataCollection.WarehouseDeliveryObjects[^1].Name);

        var existingObject = duplicateDetails.StageData.DataCollection.WarehouseDeliveryObjects[0];
        var invalidExistingQuantity = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/warehouse-delivery-objects",
            new[]
            {
                new { objectId = existingObject.ObjectId, name = existingObject.Name, quantity = 2 },
            });
        Assert.Equal(HttpStatusCode.BadRequest, invalidExistingQuantity.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var persistedObjects = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId)
            .OrderBy(x => x.Sequence)
            .ToListAsync();

        Assert.Equal(5, persistedObjects.Count);
        Assert.Equal("Regały suche 1/5", persistedObjects[0].Name);
        Assert.Equal("Regały suche 5/5", persistedObjects[^1].Name);
    }

    [Fact]
    public async Task Warehouse_delivery_objects_malformed_payload_returns_sanitized_validation_error()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var coordinatorClient = CreateAuthedClient(await Login(seeded.CoordinatorLogin, "HASLO4"));

        using var request = new HttpRequestMessage(
            HttpMethod.Put,
            $"/api/orders-v2/orders/{Guid.NewGuid()}/warehouse-delivery-objects")
        {
            Content = new StringContent("{\"name\":\"xss\"}", Encoding.UTF8, "application/json"),
        };

        var response = await coordinatorClient.SendAsync(request);
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("VALIDATION_INVALID_PAYLOAD", body);
        Assert.DoesNotContain("Remodul.", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("System.Collections", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("JsonException", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("traceId", body, StringComparison.OrdinalIgnoreCase);
    }
}
