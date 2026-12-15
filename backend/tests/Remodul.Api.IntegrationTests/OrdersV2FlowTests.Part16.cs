using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Orders_v2_technical_pdf_upload_rejects_oversized_file()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var orderId = await CreateDraftOrder(specialistClient, seeded, "SAP-UPLOAD-LIMIT-TECH-1", "Warszawa, ul. Upload 1");
        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        using var multipart = new MultipartFormDataContent();
        using var fileContent = new ByteArrayContent(new byte[(15 * 1024 * 1024) + 1]);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        multipart.Add(fileContent, "file", "oversized-technical.pdf");

        var response = await specialistClient.PostAsync($"/api/orders-v2/orders/{orderId}/technical-pdf/old", multipart);

        await AssertTransportUploadLimitRejected(response);
    }

    [Fact]
    public async Task Orders_v2_work_documentation_upload_route_is_not_available()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await PrepareOrderForExecutionUpload(seeded, specialistClient, coordinatorClient, "SAP-UPLOAD-LIMIT-EXEC-1", "Warszawa, ul. Upload 2");

        using var multipart = new MultipartFormDataContent();
        using var fileContent = new ByteArrayContent(new byte[(15 * 1024 * 1024) + 1]);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        multipart.Add(fileContent, "file", "oversized-work-documentation.pdf");

        var response = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/work-documentation", multipart);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Orders_v2_generated_workDocumentation_manual_upload_route_is_not_available()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateDraftOrder(specialistClient, seeded, "SAP-UPLOAD-LIMIT-GEN-1", "Warszawa, ul. Upload 3");

        using var multipart = new MultipartFormDataContent();
        using var fileContent = new ByteArrayContent(new byte[(15 * 1024 * 1024) + 1]);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        multipart.Add(fileContent, "file", "oversized-generated.pdf");

        var response = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/work-documentation/generated-pdf", multipart);

        Assert.Equal(HttpStatusCode.MethodNotAllowed, response.StatusCode);
    }

    private async Task<Guid> CreateDraftOrder(HttpClient specialistClient, SeededOrdersV2Fixture seeded, string sapNumber, string location)
    {
        await EnsureActiveContract(seeded, templateDayOfWeek: 5, leadTimeDays: 7);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location,
            sapNumber,
            executionDate = "2026-03-20",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);
        return created.OrderId;
    }

    private async Task<Guid> PrepareOrderForExecutionUpload(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        string sapNumber,
        string location)
    {
        var orderId = await CreateDraftOrder(specialistClient, seeded, sapNumber, location);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji", new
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

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = $"+48 700 55{Random.Shared.Next(10, 99)} {Random.Shared.Next(10, 99)}",
            email = $"upload_limit_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2300",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        return orderId;
    }

    private static async Task AssertTransportUploadLimitRejected(HttpResponseMessage response)
    {
        Assert.True(
            response.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.RequestEntityTooLarge,
            $"Expected transport/form upload limit rejection, got {(int)response.StatusCode} {response.StatusCode}.");

        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("VALIDATION_FILE_TOO_LARGE", body, StringComparison.Ordinal);
    }
}
