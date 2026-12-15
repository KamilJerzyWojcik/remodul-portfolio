using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Foreman_media_init_returns_field_errors_for_oversized_strings()
    {
        using var context = await PrepareForemanMediaExecutionContext();

        var response = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/init",
            new
            {
                clientMediaId = new string('c', 101),
                context = "during",
                objectId = new string('o', 101),
                shotKey = new string('s', 33),
                mime = new string('m', 101),
                size = 6,
                sha256 = new string('a', 129),
                mutationId = new string('u', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "clientMediaId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "objectId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "shotKey" && error.Message == "Maximum length is 32.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mime" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "sha256" && error.Message == "Maximum length is 128.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");
    }

    [Fact]
    public async Task Foreman_media_content_returns_field_error_for_too_long_mediaId()
    {
        using var context = await PrepareForemanMediaExecutionContext();
        using var binary = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        binary.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");

        var response = await context.SubcontractorClient.PutAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/{new string('m', 101)}/content",
            binary);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mediaId" && error.Message == "Maximum length is 100.");
    }

    [Fact]
    public async Task Foreman_media_complete_returns_field_errors_for_oversized_strings()
    {
        using var context = await PrepareInitializedForemanMediaContext();

        var response = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-media/{new string('m', 101)}/complete",
            new
            {
                mutationId = new string('u', 101),
                tagKind = "custom",
                tagValue = new string('t', 121),
                additionalTags = new[]
                {
                    new { kind = "custom", value = new string('a', 121) },
                },
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mediaId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "tagValue" && error.Message == "Maximum length is 120.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "additionalTags[0].value" && error.Message == "Maximum length is 120.");
    }

    [Fact]
    public async Task Foreman_media_tags_returns_field_errors_for_oversized_strings()
    {
        var fixture = await PrepareCompletedForemanMediaPreview();
        var subcontractorToken = await Login(fixture.Seeded.SubcontractorLogin, "HASLO5");
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var response = await subcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{fixture.OrderId}/foreman-media/{new string('m', 101)}/tags",
            new
            {
                mutationId = new string('u', 101),
                tagKind = "custom",
                tagValue = new string('t', 121),
                additionalTags = new[]
                {
                    new { kind = "custom", value = new string('a', 121) },
                },
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mediaId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "tagValue" && error.Message == "Maximum length is 120.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "additionalTags[0].value" && error.Message == "Maximum length is 120.");
    }

    [Fact]
    public async Task Foreman_media_archive_and_preview_return_field_errors_for_oversized_strings()
    {
        var fixture = await PrepareCompletedForemanMediaPreview();
        var subcontractorToken = await Login(fixture.Seeded.SubcontractorLogin, "HASLO5");
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var archiveResponse = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{fixture.OrderId}/foreman-media/{new string('m', 101)}/archive",
            new
            {
                reason = "replaced",
                replacementMediaId = new string('r', 101),
                mutationId = new string('u', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, archiveResponse.StatusCode);
        var archivePayload = await archiveResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(archivePayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", archivePayload.Code);
        Assert.Contains(archivePayload.FieldErrors ?? [], error => error.Field == "mediaId" && error.Message == "Maximum length is 100.");
        Assert.Contains(archivePayload.FieldErrors ?? [], error => error.Field == "replacementMediaId" && error.Message == "Maximum length is 100.");
        Assert.Contains(archivePayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");

        var previewResponse = await subcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{fixture.OrderId}/foreman-media/{new string('m', 101)}/preview");

        Assert.Equal(HttpStatusCode.BadRequest, previewResponse.StatusCode);
        var previewPayload = await previewResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(previewPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", previewPayload.Code);
        Assert.Contains(previewPayload.FieldErrors ?? [], error => error.Field == "mediaId" && error.Message == "Maximum length is 100.");
    }

    private async Task<PreparedForemanMediaExecutionContext> PrepareForemanMediaExecutionContext()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");

        var specialistClient = CreateAuthedClient(specialistToken);
        var coordinatorClient = CreateAuthedClient(coordinatorToken);
        var subcontractorClient = CreateAuthedClient(subcontractorToken);
        var partnerClient = CreateAuthedClient(partnerToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Foreman Media 8",
            sapNumber = $"SAP-FM-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate = "2026-03-18",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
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
                additionalInformation = "Foreman media fixture",
            });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markTechnicalReady = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h",
            content: null);
        Assert.Equal(HttpStatusCode.OK, markTechnicalReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Foreman",
            phone = "+48 600 111 334",
            email = $"foreman_media_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var saveCrew = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "3200",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
            });
        Assert.Equal(HttpStatusCode.OK, saveCrew.StatusCode);

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment",
            new { subcontractorId = seeded.SubcontractorId });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        return new PreparedForemanMediaExecutionContext(created.OrderId, specialistClient, coordinatorClient, subcontractorClient, partnerClient);
    }

    private async Task<PreparedInitializedForemanMediaContext> PrepareInitializedForemanMediaContext()
    {
        var execution = await PrepareForemanMediaExecutionContext();

        var initResponse = await execution.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{execution.OrderId}/foreman-media/init",
            new
            {
                clientMediaId = $"photo-init-{Guid.NewGuid():N}",
                context = "before",
                objectId = (string?)null,
                shotKey = (string?)null,
                mime = "image/jpeg",
                size = 6,
                sha256 = (string?)null,
                mutationId = $"init-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, initResponse.StatusCode);
        var initPayload = await initResponse.Content.ReadFromJsonAsync<JsonObject>();
        var mediaId = initPayload?["mediaId"]?.GetValue<string>();
        Assert.False(string.IsNullOrWhiteSpace(mediaId));

        using var binary = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        binary.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        var uploadResponse = await execution.SubcontractorClient.PutAsync(
            $"/api/orders-v2/orders/{execution.OrderId}/foreman-media/{mediaId}/content",
            binary);
        Assert.Equal(HttpStatusCode.OK, uploadResponse.StatusCode);

        return new PreparedInitializedForemanMediaContext(execution, mediaId!);
    }

    private sealed class PreparedForemanMediaExecutionContext(
        Guid orderId,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        HttpClient subcontractorClient,
        HttpClient partnerClient) : IDisposable
    {
        public Guid OrderId { get; } = orderId;
        public HttpClient SpecialistClient { get; } = specialistClient;
        public HttpClient CoordinatorClient { get; } = coordinatorClient;
        public HttpClient SubcontractorClient { get; } = subcontractorClient;
        public HttpClient PartnerClient { get; } = partnerClient;

        public void Dispose()
        {
            SpecialistClient.Dispose();
            CoordinatorClient.Dispose();
            SubcontractorClient.Dispose();
            PartnerClient.Dispose();
        }
    }

    private sealed class PreparedInitializedForemanMediaContext(
        PreparedForemanMediaExecutionContext execution,
        string mediaId) : IDisposable
    {
        public Guid OrderId { get; } = execution.OrderId;
        public HttpClient SubcontractorClient { get; } = execution.SubcontractorClient;
        public string MediaId { get; } = mediaId;

        public void Dispose() => execution.Dispose();
    }
}
