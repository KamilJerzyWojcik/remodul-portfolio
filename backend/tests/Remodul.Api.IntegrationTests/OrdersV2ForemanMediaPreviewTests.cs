using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Foreman_media_preview_returns_uploaded_binary_for_actor_in_scope()
    {
        var fixture = await PrepareCompletedForemanMediaPreview();
        var subcontractorToken = await Login(fixture.Seeded.SubcontractorLogin, "HASLO5");
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var response = await subcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{fixture.OrderId}/foreman-media/{fixture.Media.MediaId}/preview");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("image/jpeg", response.Content.Headers.ContentType?.MediaType);
        var bytes = await response.Content.ReadAsByteArrayAsync();
        Assert.Equal([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10], bytes);
    }

    [Fact]
    public async Task Foreman_media_preview_returns_not_found_for_unknown_media_and_unsafe_storage_path()
    {
        var fixture = await PrepareCompletedForemanMediaPreview();
        var subcontractorToken = await Login(fixture.Seeded.SubcontractorLogin, "HASLO5");
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var missingResponse = await subcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{fixture.OrderId}/foreman-media/missing-media/preview");

        Assert.Equal(HttpStatusCode.NotFound, missingResponse.StatusCode);
        var missingPayload = await missingResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(missingPayload);
        Assert.Equal("FOREMAN_MEDIA_NOT_FOUND", missingPayload.Code);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var completedEntry = await db.Set<OrderV2HistoryEntryEntity>().SingleAsync(
                x => x.OrderId == fixture.OrderId
                     && x.EventType == "ForemanMediaCompleted"
                     && x.MediaId == fixture.Media.MediaId);
            Assert.Equal(fixture.Media.MediaId, completedEntry.MediaId);
            Assert.NotNull(completedEntry.PayloadJson);

            var payload = JsonNode.Parse(completedEntry.PayloadJson!)!.AsObject();
            var originalStoredPath = payload["storedPath"]?.GetValue<string>();
            Assert.False(string.IsNullOrWhiteSpace(originalStoredPath));

            payload["storedPath"] = Path.Combine(
                Path.GetPathRoot(originalStoredPath!) ?? Path.DirectorySeparatorChar.ToString(),
                $"unsafe-preview-{Guid.NewGuid():N}.jpg");
            completedEntry.PayloadJson = payload.ToJsonString();
            await db.SaveChangesAsync();
        }

        var unsafeResponse = await subcontractorClient.GetAsync(
            $"/api/orders-v2/orders/{fixture.OrderId}/foreman-media/{fixture.Media.MediaId}/preview");

        Assert.Equal(HttpStatusCode.NotFound, unsafeResponse.StatusCode);
        var unsafePayload = await unsafeResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(unsafePayload);
        Assert.Equal("FOREMAN_MEDIA_NOT_FOUND", unsafePayload.Code);
    }

    [Fact]
    public async Task Foreman_media_preview_returns_forbidden_for_actor_outside_order_scope()
    {
        var fixture = await PrepareCompletedForemanMediaPreview();
        var outsiderToken = await Login(fixture.Seeded.OutsiderCoordinatorLogin, "HASLO8");
        using var outsiderClient = CreateAuthedClient(outsiderToken);

        var response = await outsiderClient.GetAsync(
            $"/api/orders-v2/orders/{fixture.OrderId}/foreman-media/{fixture.Media.MediaId}/preview");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", payload.Code);
    }

    private async Task<(SeededOrdersV2Fixture Seeded, Guid OrderId, UploadedForemanMedia Media)> PrepareCompletedForemanMediaPreview()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Preview 8",
            sapNumber = $"SAP-PREVIEW-{Guid.NewGuid():N}".ToUpperInvariant(),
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
                additionalInformation = "Preview fixture",
            });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markTechnicalReady = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h",
            content: null);
        Assert.Equal(HttpStatusCode.OK, markTechnicalReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Preview",
            phone = "+48 600 111 333",
            email = $"preview_worker_{Guid.NewGuid():N}@example.com",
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

        var uploaded = await UploadCompletedForemanMedia(
            subcontractorClient,
            created.OrderId,
            context: "before",
            clientMediaId: $"preview-photo-{Guid.NewGuid():N}",
            tagKind: "preset",
            tagValue: "sala");

        return (seeded, created.OrderId, uploaded);
    }
}
