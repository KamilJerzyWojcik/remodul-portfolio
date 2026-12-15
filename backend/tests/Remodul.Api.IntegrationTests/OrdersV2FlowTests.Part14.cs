using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Orders_v2_initialization_stage_returns_field_errors_for_invalid_guid_date_and_oversized_strings()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 5, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Stage 1",
            sapNumber = "SAP-STAGE-INIT-01",
            executionDate = "2026-03-20",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var response = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/Inicjalizacja",
            new
            {
                location = new string('L', 301),
                specialistContact = new string('S', 201),
                partnerId = "not-a-guid",
                sapNumber = new string('P', 101),
                executionDate = "20-03-2026",
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "location");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "specialistContact");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "partnerId");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "sapNumber");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "executionDate");
    }

    [Fact]
    public async Task Orders_v2_technical_stage_returns_field_errors_for_invalid_urls_and_oversized_strings()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 5, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Stage 2",
            sapNumber = "SAP-STAGE-TECH-01",
            executionDate = "2026-03-20",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var response = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                activityDescription = "Likwidacja",
                keysLocation = new string('K', 501),
                oldTechnologyPdf = "not-a-url",
                newTechnologyPdf = "ftp://example.test/new.pdf",
                workGuidelines = "Maska FFP2",
                copperInstallationScope = "Czesciowy demontaz pionu",
                aggregatesLocation = "Dach, wysokosc ok. 4m",
                crewWorkLimitations = "Praca tylko 08:00-16:00",
                itemsToTake = "Rury miedziane",
                itemsToWarehouse = "Agregat 1x",
                additionalInformation = new string('A', 2001),
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "keysLocation");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "oldTechnologyPdf");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "newTechnologyPdf");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "additionalInformation");
    }

    [Fact]
    public async Task Orders_v2_technical_stage_rejects_rooted_pdf_storage_paths_from_stage_payload()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 5, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Stage 2A",
            sapNumber = "SAP-STAGE-TECH-02",
            executionDate = "2026-03-20",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var response = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                activityDescription = "Likwidacja",
                keysLocation = "U ochrony",
                oldTechnologyPdf = "/var/remodul/orders/old-technology.pdf",
                newTechnologyPdf = "/var/remodul/orders/new-technology.pdf",
                workGuidelines = "Maska FFP2",
                copperInstallationScope = "Czesciowy demontaz pionu",
                aggregatesLocation = "Dach, wysokosc ok. 4m",
                crewWorkLimitations = "Praca tylko 08:00-16:00",
                itemsToTake = "Rury miedziane",
                itemsToWarehouse = "Agregat 1x",
                additionalInformation = "Bez uwag",
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "oldTechnologyPdf");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "newTechnologyPdf");
    }

    [Fact]
    public async Task Orders_v2_execution_stage_returns_field_errors_for_invalid_amount_url_and_invoice_flag()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 5, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Stage 3",
            sapNumber = "SAP-STAGE-EXEC-01",
            executionDate = "2026-03-20",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var createWorkerA = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Iga",
            lastName = "Monter",
            phone = "+48 700 333 111",
            email = $"stage_exec_worker_a_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorkerA.StatusCode);
        var workerA = await createWorkerA.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerA);

        var createWorkerB = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Olek",
            lastName = "Monter",
            phone = "+48 700 333 112",
            email = $"stage_exec_worker_b_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorkerB.StatusCode);
        var workerB = await createWorkerB.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(workerB);

        var response = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/WRealizacji",
            new
            {
                demolitionAmount = "12,34,56",
                workDocumentationPdf = "work-documentation.pdf",
                invoiceIssued = "maybe",
                foremanWorkerId = workerA.WorkerId,
                workerIds = new[] { workerA.WorkerId, workerB.WorkerId },
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "demolitionAmount");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "workDocumentationPdf");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "invoiceIssued");
    }
}
