using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Generated_work_documentation_pdf_can_be_generated_server_side_with_draft_metadata()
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

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Krakow, ul. Generated WorkDocumentation Server 1",
            sapNumber = "SAP-GENERATED-WORK_DOCUMENTATION-SERVER-1",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var generate = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/generated-pdf/generate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);

        var generatePayload = await generate.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(generatePayload);
        Assert.Equal($"dokumentacja-prac-{created.OrderNumber}-roboczy.pdf", generatePayload["fileName"]?.GetValue<string>());
        Assert.Equal("draft", generatePayload["status"]?.GetValue<string>());
        Assert.True(generatePayload["isDraft"]?.GetValue<bool>());
        Assert.False(generatePayload["isStale"]?.GetValue<bool>());
        Assert.False(string.IsNullOrWhiteSpace(generatePayload["sourceFingerprint"]?.GetValue<string>()));

        var metadata = await coordinatorClient.GetFromJsonAsync<JsonObject>(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/generated-pdf");
        Assert.NotNull(metadata);
        Assert.Equal("draft", metadata["status"]?.GetValue<string>());
        Assert.True(metadata["isDraft"]?.GetValue<bool>());
        Assert.False(metadata["isStale"]?.GetValue<bool>());
        Assert.Equal($"dokumentacja-prac-{created.OrderNumber}-roboczy.pdf", metadata["fileName"]?.GetValue<string>());

        var download = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/generated-pdf/download");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("application/pdf", download.Content.Headers.ContentType?.MediaType);
        Assert.Equal($"dokumentacja-prac-{created.OrderNumber}-roboczy.pdf", download.Content.Headers.ContentDisposition?.FileNameStar);
        var bytes = await download.Content.ReadAsByteArrayAsync();
        Assert.NotEmpty(bytes);
    }

    [Fact]
    public async Task Generated_work_documentation_pdf_is_current_after_coordinator_accepts_after_work_without_foreman_finalization()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateReadyForCoordinatorOrder(
            specialistClient,
            seeded,
            sapNumber: "SAP-GENERATED-WORK_DOCUMENTATION-AFTER-APPROVED");
        await ForceOrderRuntimeState(
            orderId,
            businessStatus: "WRealizacji",
            formStage: "WRealizacji",
            exceptionMode: false);
        await ForceForemanWorkflowState(
            orderId,
            currentStep: "after",
            beforeStatus: "confirmed",
            duringStatus: "confirmed",
            afterStatus: "confirmed",
            beforeApprovalState: "approved");

        var generate = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, orderId);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);

        var generatePayload = await generate.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(generatePayload);
        Assert.Equal("current", generatePayload["status"]?.GetValue<string>());
        Assert.False(generatePayload["isDraft"]?.GetValue<bool>());
        Assert.False(generatePayload["isStale"]?.GetValue<bool>());
        Assert.DoesNotContain("-roboczy", generatePayload["fileName"]?.GetValue<string>());

        var download = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{orderId}/work-documentation/generated-pdf/download");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("application/pdf", download.Content.Headers.ContentType?.MediaType);
        var bytes = await download.Content.ReadAsByteArrayAsync();
        Assert.NotEmpty(bytes);
    }

    [Fact]
    public async Task Generated_work_documentation_pdf_stays_current_after_foreman_finalizes_after_work()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var orderId = await CreateReadyForCoordinatorOrder(
            specialistClient,
            seeded,
            sapNumber: "SAP-GENERATED-WORK_DOCUMENTATION-AFTER-FINALIZED");
        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);

        await ForceOrderRuntimeState(
            orderId,
            businessStatus: "WRealizacji",
            formStage: "WRealizacji",
            exceptionMode: false);
        await ForceForemanWorkflowState(
            orderId,
            currentStep: "after",
            beforeStatus: "confirmed",
            duringStatus: "confirmed",
            afterStatus: "confirmed",
            beforeApprovalState: "approved");

        var generate = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, orderId);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);
        var generated = await generate.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(generated);
        Assert.Equal("current", generated["status"]?.GetValue<string>());
        Assert.False(generated["isStale"]?.GetValue<bool>());

        var finalize = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/finalize",
            new
            {
                mutationId = $"finalize-after-pdf-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, finalize.StatusCode);

        var metadata = await coordinatorClient.GetFromJsonAsync<JsonObject>(
            $"/api/orders-v2/orders/{orderId}/work-documentation/generated-pdf");
        Assert.NotNull(metadata);
        Assert.Equal("current", metadata["status"]?.GetValue<string>());
        Assert.False(metadata["isDraft"]?.GetValue<bool>());
        Assert.False(metadata["isStale"]?.GetValue<bool>());

        var approve = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/work-documentation/coordinator-approval",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);
    }

    [Fact]
    public async Task Generated_work_documentation_pdf_can_be_read_and_downloaded_with_draft_metadata()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Krakow, ul. Generated WorkDocumentation 1",
            sapNumber = "SAP-GENERATED-WORK_DOCUMENTATION-1",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var generate = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);

        var generatedFileName = $"dokumentacja-prac-{created.OrderNumber}-roboczy.pdf";
        var generatePayload = await generate.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(generatePayload);
        Assert.Equal(generatedFileName, generatePayload["fileName"]?.GetValue<string>());
        Assert.Equal("draft", generatePayload["status"]?.GetValue<string>());
        Assert.True(generatePayload["isDraft"]?.GetValue<bool>());
        Assert.False(generatePayload["isStale"]?.GetValue<bool>());
        Assert.False(string.IsNullOrWhiteSpace(generatePayload["sourceFingerprint"]?.GetValue<string>()));

        var metadata = await coordinatorClient.GetFromJsonAsync<JsonObject>(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/generated-pdf");
        Assert.NotNull(metadata);
        Assert.Equal("draft", metadata["status"]?.GetValue<string>());
        Assert.True(metadata["isDraft"]?.GetValue<bool>());
        Assert.False(metadata["isStale"]?.GetValue<bool>());
        Assert.Equal(generatedFileName, metadata["fileName"]?.GetValue<string>());

        var download = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/generated-pdf/download");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("application/pdf", download.Content.Headers.ContentType?.MediaType);
        Assert.Equal(generatedFileName, download.Content.Headers.ContentDisposition?.FileNameStar);
        var bytes = await download.Content.ReadAsByteArrayAsync();
        Assert.NotEmpty(bytes);
    }

    [Fact]
    public async Task Generated_work_documentation_pdf_becomes_stale_after_workDocumentation_source_data_changes()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Wroclaw, ul. Generated WorkDocumentation 2",
            sapNumber = "SAP-GENERATED-WORK_DOCUMENTATION-2",
            executionDate = "2026-03-25",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var generate = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
            {
                Id = Guid.NewGuid(),
                OrderId = created.OrderId,
                OccurredAt = DateTimeOffset.UtcNow.AddSeconds(1),
                EventType = "ForemanMediaCompleted",
                ActorRole = "Pracownik",
                ActorAccountId = null,
                PayloadJson = """
                    {"mediaId":"generated-stale-1","context":"after","clientMediaId":"generated-stale-1","storedPath":"/tmp/generated-stale.jpg","contentType":"image/jpeg","size":10}
                    """,
            });
            await db.SaveChangesAsync();
        }

        var metadata = await coordinatorClient.GetFromJsonAsync<JsonObject>(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/generated-pdf");
        Assert.NotNull(metadata);
        Assert.Equal("stale", metadata["status"]?.GetValue<string>());
        Assert.True(metadata["isDraft"]?.GetValue<bool>());
        Assert.True(metadata["isStale"]?.GetValue<bool>());
    }

    [Fact]
    public async Task Generated_work_documentation_pdf_source_builder_uses_contractor_branding_from_iam_profile()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var contractorToken = await Login(seeded.ContractorOwnerLogin, "HASLO3");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var contractorClient = CreateAuthedClient(contractorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Branding 15",
            sapNumber = "SAP-GENERATED-BRANDING-1",
            executionDate = "2026-03-27",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var renameResponse = await contractorClient.PutAsJsonAsync("/api/contractor/company-profile", new
        {
            companyName = "Branding Partner Pro",
        });
        Assert.Equal(HttpStatusCode.OK, renameResponse.StatusCode);

        using (var multipart = new MultipartFormDataContent())
        using (var logoContent = new ByteArrayContent([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))
        {
            logoContent.Headers.ContentType = new MediaTypeHeaderValue("image/png");
            multipart.Add(logoContent, "file", "work-documentation-logo.png");

            var uploadResponse = await contractorClient.PostAsync("/api/contractor/company-profile/logo", multipart);
            Assert.Equal(HttpStatusCode.OK, uploadResponse.StatusCode);
        }

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sourceBuilder = scope.ServiceProvider.GetRequiredService<OrdersWorkDocumentationPdfSourceBuilder>();
        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == created.OrderId);

        var document = await sourceBuilder.Build(order, isDraft: true, CancellationToken.None);

        Assert.Equal("Branding Partner Pro", document.Metadata.ContractorCompanyName);
        Assert.Equal("Branding Partner Pro", document.Branding.CompanyName);
        Assert.StartsWith("data:image/png;base64,", document.Branding.LogoDataUrl);
        Assert.Equal("BRANDING PARTNER PRO", document.Branding.WatermarkText);
    }

    [Fact]
    public async Task Generated_work_documentation_pdf_source_builder_preserves_all_photo_tags_and_separates_client_warehouse_objects()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var warehouseman = await CreateWarehouseman(specialistClient, "warehouseman_pdf_partner");
        var created = await CreateWarehousemanScopedOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            warehouseman.WarehousemanId,
            "Poznan, ul. PDF Partner 17",
            "SAP-GENERATED-PDF-PARTNER-01",
            "2026-03-28",
            markReady: true,
            warehouseObjects: ["Regał wejściowy"]);

        var warehouseObjectId = await ReadFirstWarehouseObjectId(created.OrderId);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var sourceBuilder = scope.ServiceProvider.GetRequiredService<OrdersWorkDocumentationPdfSourceBuilder>();
        var occurredAt = DateTimeOffset.UtcNow;

        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = created.OrderId,
            OccurredAt = occurredAt,
            EventType = "ForemanMediaCompleted",
            ActorRole = "Brygadzista",
            ActorAccountId = null,
            PayloadJson = """
                {"mediaId":"before-photo-1","context":"before","clientMediaId":"before-client-1","tagValue":"wejscie","additionalTags":[{"kind":"custom","value":"tabliczka"},{"kind":"custom","value":"zaplecze"}],"contentType":"image/jpeg","size":12,"createdAt":"2026-03-28T08:10:00Z"}
                """,
        });
        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = created.OrderId,
            OccurredAt = occurredAt.AddSeconds(1),
            EventType = "ForemanMediaTagsUpdated",
            ActorRole = "Brygadzista",
            ActorAccountId = null,
            PayloadJson = """
                {"mediaId":"before-photo-1","tagValue":"sala","additionalTags":[{"kind":"custom","value":"tabliczka"},{"kind":"custom","value":"zaplecze"},{"kind":"custom","value":"tabliczka"}]}
                """,
        });
        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = created.OrderId,
            OccurredAt = occurredAt.AddSeconds(2),
            EventType = "ForemanMediaCompleted",
            ActorRole = "Brygadzista",
            ActorAccountId = null,
            PayloadJson = $$"""
                {"mediaId":"warehouse-front-1","context":"during","objectId":"{{warehouseObjectId}}","shotKey":"front","clientMediaId":"warehouse-front-client-1","tagValue":"agregat","additionalTags":[{"kind":"custom","value":"magazyn"}],"contentType":"image/jpeg","size":18,"createdAt":"2026-03-28T08:12:00Z"}
                """,
        });
        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = created.OrderId,
            OccurredAt = occurredAt.AddSeconds(3),
            EventType = "ForemanDuringShotUpserted",
            ActorRole = "Brygadzista",
            ActorAccountId = null,
            PayloadJson = $$"""
                {"objectId":"{{warehouseObjectId}}","shotKey":"front","mediaId":"warehouse-front-1","clientPhotoId":"warehouse-front-client-1"}
                """,
        });
        await db.SaveChangesAsync();

        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == created.OrderId);

        var document = await sourceBuilder.Build(order, isDraft: true, CancellationToken.None);

        var beforePhoto = Assert.Single(document.BeforePhotos);
        Assert.Equal(["sala", "tabliczka", "zaplecze"], beforePhoto.Tags);
        Assert.Empty(document.DuringObjects);

        var warehouseObject = Assert.Single(document.ClientWarehouseObjects);
        Assert.Equal(warehouseObjectId.ToString(), warehouseObject.ObjectId);
        var warehouseFrontShot = Assert.Single(warehouseObject.Shots, x => x.SlotKey == "front");
        Assert.NotNull(warehouseFrontShot.Photo);
        Assert.Equal(["agregat", "magazyn"], warehouseFrontShot.Photo!.Tags);
    }

    [Fact]
    public async Task Generated_work_documentation_pdf_source_builder_uses_order_owned_location_even_when_newer_coordinator_history_has_no_location()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        const string initialLocation = "Poznan, ul. PDF Lokalizacja 1";
        const string updatedLocation = "Poznan, ul. PDF Lokalizacja 77";

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = initialLocation,
            sapNumber = "SAP-PDF-LOCATION-01",
            executionDate = "2026-03-28",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var updateInitialization = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/Inicjalizacja",
            new
            {
                location = updatedLocation,
                specialistContact = "Jan Specjalista",
                partnerId = seeded.PartnerId,
                sapNumber = "SAP-PDF-LOCATION-01",
                executionDate = "2026-03-28",
            });
        Assert.Equal(HttpStatusCode.OK, updateInitialization.StatusCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = created.OrderId,
            OccurredAt = DateTimeOffset.UtcNow.AddMinutes(1),
            EventType = "CoordinatorDataCollectionUpdated",
            ActorRole = "Koordynator",
            ActorAccountId = seeded.ContractorTenantId,
            PayloadJson = """
                {"estimatedAmount":"4100"}
                """,
        });
        await db.SaveChangesAsync();

        var sourceBuilder = scope.ServiceProvider.GetRequiredService<OrdersWorkDocumentationPdfSourceBuilder>();
        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == created.OrderId);
        var document = await sourceBuilder.Build(order, isDraft: true, CancellationToken.None);

        Assert.Equal(updatedLocation, document.Metadata.Location);
    }

    [Fact]
    public async Task Legacy_rows_without_order_location_fall_back_to_order_created_for_reads_and_pdf()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        const string legacyLocation = "Gdansk, ul. Legacyjna 19";

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = legacyLocation,
            sapNumber = "SAP-PDF-LEGACY-01",
            executionDate = "2026-03-29",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"UPDATE orders.orders SET \"Location\" = NULL WHERE \"Id\" = {created.OrderId}");

        var details = await specialistClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.Equal(legacyLocation, details.Location);

        var list = await coordinatorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(list);
        var listRow = Assert.Single(list, x => x.OrderId == created.OrderId);
        Assert.Equal(legacyLocation, listRow.Location);

        var sourceBuilder = scope.ServiceProvider.GetRequiredService<OrdersWorkDocumentationPdfSourceBuilder>();
        var order = await db.Set<OrderV2OrderEntity>().AsNoTracking().SingleAsync(x => x.Id == created.OrderId);
        var document = await sourceBuilder.Build(order, isDraft: true, CancellationToken.None);

        Assert.Equal(legacyLocation, document.Metadata.Location);
    }

    [Fact]
    public async Task Sealed_work_documentation_pdf_can_be_downloaded_and_blocks_further_workDocumentation_mutations()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);
        var seedCompletedWorkDocumentation = await _fixture.Client.PostAsync($"/api/test/orders-v2/orders/{orderId}/seed-complete-foreman-work-documentation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedCompletedWorkDocumentation.StatusCode);

        var generateGeneratedWorkDocumentation = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, orderId);
        Assert.Equal(HttpStatusCode.OK, generateGeneratedWorkDocumentation.StatusCode);

        var approveWorkDocumentation = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/work-documentation/coordinator-approval",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approveWorkDocumentation.StatusCode);

        await ApproveModernizationProtocolForExecution(coordinatorClient, partnerClient, orderId);

        var markExecutionDone = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.OK, markExecutionDone.StatusCode);

        var details = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{orderId}");
        Assert.NotNull(details);
        var sealedWorkDocumentationPdf = details.StageData?.Invoice?.SealedWorkDocumentationPdf;
        Assert.NotNull(sealedWorkDocumentationPdf);
        Assert.Equal("sealed", sealedWorkDocumentationPdf.Status);
        Assert.False(string.IsNullOrWhiteSpace(sealedWorkDocumentationPdf.FileName));

        var download = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/work-documentation/sealed-pdf/download");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("application/pdf", download.Content.Headers.ContentType?.MediaType);
        Assert.Equal(sealedWorkDocumentationPdf.FileName, download.Content.Headers.ContentDisposition?.FileNameStar);
        var bytes = await download.Content.ReadAsByteArrayAsync();
        Assert.NotEmpty(bytes);

        var generateAfterSeal = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, orderId);
        Assert.Equal(HttpStatusCode.Conflict, generateAfterSeal.StatusCode);
        var generateAfterSealError = await generateAfterSeal.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(generateAfterSealError);
        Assert.Equal("VALIDATION_WORK_DOCUMENTATION_ALREADY_SEALED", generateAfterSealError.Code);

        var approveAfterSeal = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/work-documentation/coordinator-approval",
            content: null);
        Assert.Equal(HttpStatusCode.Conflict, approveAfterSeal.StatusCode);
        var approveAfterSealError = await approveAfterSeal.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(approveAfterSealError);
        Assert.Equal("VALIDATION_WORK_DOCUMENTATION_ALREADY_SEALED", approveAfterSealError.Code);
    }

    private static Task<HttpResponseMessage> GenerateGeneratedWorkDocumentationPdf(
        HttpClient coordinatorClient,
        Guid orderId)
        => coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/work-documentation/generated-pdf/generate", content: null);
}
