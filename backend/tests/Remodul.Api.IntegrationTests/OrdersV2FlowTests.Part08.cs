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
    public async Task Cadrowe_endpoints_return_duplicate_validation_codes_and_inactive_managed_user_code()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var clientOwnerToken = await Login(seeded.ClientOwnerLogin, "HASLO1");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var clientOwnerClient = CreateAuthedClient(clientOwnerToken);

        var duplicatePartnerEmail = $"partner_duplicate_{Guid.NewGuid():N}@example.com";
        var createPartner = await specialistClient.PostAsJsonAsync("/api/orders-v2/partners", new
        {
            firstName = "Partner",
            lastName = "Duplikat",
            phone = "+48 500 610 010",
            email = duplicatePartnerEmail,
        });
        Assert.Equal(HttpStatusCode.Created, createPartner.StatusCode);

        var duplicatePartner = await specialistClient.PostAsJsonAsync("/api/orders-v2/partners", new
        {
            firstName = "Partner",
            lastName = "Duplikat",
            phone = "+48 500 610 011",
            email = duplicatePartnerEmail,
        });
        Assert.Equal(HttpStatusCode.Conflict, duplicatePartner.StatusCode);
        var duplicatePartnerPayload = await duplicatePartner.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(duplicatePartnerPayload);
        Assert.Equal("VALIDATION_LOGIN_DUPLICATE", duplicatePartnerPayload.Code);

        var duplicateSubcontractorEmail = $"subcontractor_duplicate_{Guid.NewGuid():N}@example.com";
        var createSubcontractor = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/subcontractors", new
        {
            firstName = "Podwykonawca",
            lastName = "Duplikat",
            phone = "+48 600 610 010",
            email = duplicateSubcontractorEmail,
        });
        Assert.Equal(HttpStatusCode.Created, createSubcontractor.StatusCode);

        var duplicateSubcontractor = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/subcontractors", new
        {
            firstName = "Podwykonawca",
            lastName = "Duplikat",
            phone = "+48 600 610 011",
            email = duplicateSubcontractorEmail,
        });
        Assert.Equal(HttpStatusCode.Conflict, duplicateSubcontractor.StatusCode);
        var duplicateSubcontractorPayload = await duplicateSubcontractor.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(duplicateSubcontractorPayload);
        Assert.Equal("VALIDATION_SUBCONTRACTOR_EMAIL_DUPLICATE", duplicateSubcontractorPayload.Code);

        var duplicateWorkerEmail = $"worker_duplicate_{Guid.NewGuid():N}@example.com";
        var createWorker = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Worker",
            lastName = "Duplikat",
            phone = "+48 700 610 010",
            email = duplicateWorkerEmail,
        });
        Assert.Equal(HttpStatusCode.Created, createWorker.StatusCode);

        var duplicateWorker = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Worker",
            lastName = "Duplikat",
            phone = "+48 700 610 011",
            email = duplicateWorkerEmail,
        });
        Assert.Equal(HttpStatusCode.Conflict, duplicateWorker.StatusCode);
        var duplicateWorkerPayload = await duplicateWorker.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(duplicateWorkerPayload);
        Assert.Equal("VALIDATION_WORKER_EMAIL_DUPLICATE", duplicateWorkerPayload.Code);

        var specialistsResponse = await clientOwnerClient.GetAsync("/api/orders-v2/specialists?includeInactive=true");
        Assert.Equal(HttpStatusCode.OK, specialistsResponse.StatusCode);
        var specialists = await specialistsResponse.Content.ReadFromJsonAsync<List<OrderV2ManagedUserResponse>>();
        Assert.NotNull(specialists);
        var seededSpecialist = Assert.Single(specialists, x => x.Email == seeded.SpecialistLogin);

        var deactivateSpecialist = await clientOwnerClient.PostAsync($"/api/orders-v2/specialists/{seededSpecialist.AccountId}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.OK, deactivateSpecialist.StatusCode);

        var resetInactiveSpecialist = await clientOwnerClient.PostAsync($"/api/orders-v2/specialists/{seededSpecialist.AccountId}/reset-password", content: null);
        Assert.Equal(HttpStatusCode.Conflict, resetInactiveSpecialist.StatusCode);
        var resetInactivePayload = await resetInactiveSpecialist.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(resetInactivePayload);
        Assert.Equal("MANAGED_USER_INACTIVE", resetInactivePayload.Code);
    }


    [Fact]
    public async Task Subcontractor_management_returns_not_found_for_unknown_subcontractor()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        var missingSubcontractorId = Guid.NewGuid();

        var updateMissing = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/subcontractors/{missingSubcontractorId}",
            new
            {
                firstName = "Missing",
                lastName = "Subcontractor",
                phone = "+48 600 620 010",
                email = $"missing_subcontractor_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.NotFound, updateMissing.StatusCode);
        var updateMissingPayload = await updateMissing.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(updateMissingPayload);
        Assert.Equal("SUBCONTRACTOR_NOT_FOUND", updateMissingPayload.Code);

        var resetMissing = await coordinatorClient.PostAsync($"/api/orders-v2/subcontractors/{missingSubcontractorId}/reset-password", content: null);
        Assert.Equal(HttpStatusCode.NotFound, resetMissing.StatusCode);
        var resetMissingPayload = await resetMissing.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(resetMissingPayload);
        Assert.Equal("SUBCONTRACTOR_NOT_FOUND", resetMissingPayload.Code);

        var deactivateMissing = await coordinatorClient.PostAsync($"/api/orders-v2/subcontractors/{missingSubcontractorId}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.NotFound, deactivateMissing.StatusCode);
        var deactivateMissingPayload = await deactivateMissing.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(deactivateMissingPayload);
        Assert.Equal("SUBCONTRACTOR_NOT_FOUND", deactivateMissingPayload.Code);
    }


    [Fact]
    public async Task Notifications_endpoints_are_not_exposed_after_cleanup()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var notificationsList = await coordinatorClient.GetAsync("/api/orders-v2/notifications");
        Assert.Equal(HttpStatusCode.NotFound, notificationsList.StatusCode);

        var markUnknown = await coordinatorClient.PostAsync($"/api/orders-v2/notifications/{Guid.NewGuid()}/read", content: null);
        Assert.Equal(HttpStatusCode.NotFound, markUnknown.StatusCode);
    }


    [Fact]
    public async Task WorkDocumentation_download_returns_not_found_when_legacy_execution_route_or_technical_file_missing()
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

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. MissingWorkDocumentation 1",
            sapNumber = "SAP-WORK_DOCUMENTATION-NOTFOUND-1",
            executionDate = "2026-03-18",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var missingWorkDocumentation = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/work-documentation");
        Assert.Equal(HttpStatusCode.NotFound, missingWorkDocumentation.StatusCode);

        var missingTechnicalWorkDocumentation = await specialistClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/technical-pdf/old");
        Assert.Equal(HttpStatusCode.NotFound, missingTechnicalWorkDocumentation.StatusCode);
        var missingTechnicalWorkDocumentationPayload = await missingTechnicalWorkDocumentation.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(missingTechnicalWorkDocumentationPayload);
        Assert.Equal("ORDER_WORK_DOCUMENTATION_NOT_FOUND", missingTechnicalWorkDocumentationPayload.Code);
    }


    [Fact]
    public async Task WorkDocumentation_download_rejects_paths_outside_storage_root_for_technical_documents()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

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
            location = "Gdansk, ul. OutsideRoot 1",
            sapNumber = "SAP-WORK_DOCUMENTATION-PATH-INVALID-1",
            executionDate = "2026-03-19",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var outsidePath = Path.GetTempFileName();
        await File.WriteAllTextAsync(outsidePath, "%PDF-1.4\n%%EOF");

        try
        {
            await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

                AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
                {
                    Id = Guid.NewGuid(),
                    OrderId = created.OrderId,
                    OccurredAt = DateTimeOffset.UtcNow.AddSeconds(1),
                    EventType = "TechnicalDataUpdated",
                    ActorRole = "Specjalista",
                    ActorAccountId = null,
                    PayloadJson = JsonSerializer.Serialize(new
                    {
                        oldTechnologyPdf = outsidePath,
                        oldTechnologyPdfFileName = "outside-root-technical.pdf",
                    }),
                });

                await db.SaveChangesAsync();
            }

            var executionDownload = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/work-documentation");
            Assert.Equal(HttpStatusCode.NotFound, executionDownload.StatusCode);

            var technicalDownload = await specialistClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/technical-pdf/old");
            Assert.Equal(HttpStatusCode.NotFound, technicalDownload.StatusCode);
            var technicalPayload = await technicalDownload.Content.ReadFromJsonAsync<ApiErrorResponse>();
            Assert.NotNull(technicalPayload);
            Assert.Equal("ORDER_WORK_DOCUMENTATION_NOT_FOUND", technicalPayload.Code);
        }
        finally
        {
            if (File.Exists(outsidePath))
                File.Delete(outsidePath);
        }
    }


    [Fact]
    public async Task Document_upload_endpoints_return_validation_file_format_for_invalid_payloads()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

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
            location = "Katowice, ul. InvalidFile 1",
            sapNumber = "SAP-FILE-FORMAT-1",
            executionDate = "2026-03-21",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        using (var invalidTechnicalMultipart = new MultipartFormDataContent())
        using (var invalidTechnicalFile = new ByteArrayContent("not-a-pdf"u8.ToArray()))
        {
            invalidTechnicalFile.Headers.ContentType = new MediaTypeHeaderValue("text/plain");
            invalidTechnicalMultipart.Add(invalidTechnicalFile, "file", "invalid-technical.txt");

            var invalidTechnical = await specialistClient.PostAsync(
                $"/api/orders-v2/orders/{created.OrderId}/technical-pdf/old",
                invalidTechnicalMultipart);
            Assert.Equal(HttpStatusCode.BadRequest, invalidTechnical.StatusCode);
            var invalidTechnicalPayload = await invalidTechnical.Content.ReadFromJsonAsync<ApiErrorResponse>();
            Assert.NotNull(invalidTechnicalPayload);
            Assert.Equal("VALIDATION_FILE_FORMAT", invalidTechnicalPayload.Code);
        }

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

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Worker",
            lastName = "FileFormat",
            phone = "+48 700 630 010",
            email = $"worker_file_format_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2500",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        using (var invalidExecutionMultipart = new MultipartFormDataContent())
        using (var invalidExecutionFile = new ByteArrayContent("not-a-pdf"u8.ToArray()))
        {
            invalidExecutionFile.Headers.ContentType = new MediaTypeHeaderValue("text/plain");
            invalidExecutionMultipart.Add(invalidExecutionFile, "file", "invalid-execution.txt");

            var invalidExecution = await coordinatorClient.PostAsync(
                $"/api/orders-v2/orders/{created.OrderId}/work-documentation",
                invalidExecutionMultipart);
            Assert.Equal(HttpStatusCode.NotFound, invalidExecution.StatusCode);
        }

        await ApproveFinalGeneratedWorkDocumentationForSigning(coordinatorClient, created.OrderId);

        var generateModernizationProtocol = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/generate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, generateModernizationProtocol.StatusCode);

        using (var invalidProtocolMultipart = new MultipartFormDataContent())
        using (var invalidProtocolFile = new ByteArrayContent([0x01, 0x02, 0x03]))
        {
            invalidProtocolFile.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
            invalidProtocolMultipart.Add(invalidProtocolFile, "file", "signed-modernization-protocol.exe");

            var invalidProtocol = await partnerClient.PostAsync(
                $"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/upload-signed",
                invalidProtocolMultipart);
            Assert.Equal(HttpStatusCode.BadRequest, invalidProtocol.StatusCode);
            var invalidProtocolPayload = await invalidProtocol.Content.ReadFromJsonAsync<ApiErrorResponse>();
            Assert.NotNull(invalidProtocolPayload);
            Assert.Equal("VALIDATION_FILE_FORMAT", invalidProtocolPayload.Code);
        }
    }


    [Fact]
    public async Task Technical_pdf_upload_replaces_previous_file_even_when_previous_file_is_open_for_read()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Lodz, ul. ReplaceLocked 1",
            sapNumber = "SAP-WORK_DOCUMENTATION-REPLACE-LOCK-1",
            executionDate = "2026-03-22",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var firstUpload = await UploadTechnicalPdf(specialistClient, created.OrderId, "old", "locked.pdf");
        Assert.Equal(HttpStatusCode.OK, firstUpload.StatusCode);
        var firstState = await firstUpload.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(firstState);
        var lockedPath = firstState.StageData?.DataCollection?.SpecialistTechnical.OldTechnologyPdf;
        Assert.False(string.IsNullOrWhiteSpace(lockedPath));
        Assert.Contains(created.OrderId.ToString(), lockedPath);

        using var lockedStream = new FileStream(lockedPath!, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        var upload = await UploadTechnicalPdf(specialistClient, created.OrderId, "old", "replacement.pdf");
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var state = await upload.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(state);
        Assert.NotEqual(lockedPath, state.StageData?.DataCollection?.SpecialistTechnical.OldTechnologyPdf);
        Assert.Contains(created.OrderId.ToString(), state.StageData?.DataCollection?.SpecialistTechnical.OldTechnologyPdf);
    }
}


