using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Coordinator_documents_manifest_lists_specialist_workDocumentation_and_modernization_protocol_without_storage_paths()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var partnerToken = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var outsiderCoordinatorToken = await Login(seeded.OutsiderCoordinatorLogin, "HASLO8");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);
        using var outsiderCoordinatorClient = CreateAuthedClient(outsiderCoordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Dokumentowa 77",
            sapNumber = $"SAP-DOCS-{Guid.NewGuid():N}"[..20],
            executionDate = "2026-04-03",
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
            copperInstallationScope = "Demontaz pionu",
            aggregatesLocation = "Dach",
            crewWorkLimitations = "Praca 08:00-16:00",
            itemsToTake = "Rury miedziane",
            itemsToWarehouse = "Agregat",
            additionalInformation = "Koordynator na miejscu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var uploadOldTechnology = await UploadTechnicalPdf(specialistClient, created.OrderId, "old", "old-tech.pdf");
        Assert.Equal(HttpStatusCode.OK, uploadOldTechnology.StatusCode);
        var uploadNewTechnology = await UploadTechnicalPdf(specialistClient, created.OrderId, "new", "new-tech.pdf");
        Assert.Equal(HttpStatusCode.OK, uploadNewTechnology.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Brygadzista",
            phone = "+48 700 123 456",
            email = $"docs-worker-{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            estimatedAmount = "2300",
            foremanWorkerId = worker.WorkerId,
            workerIds = new[] { worker.WorkerId },
            subcontractorId = string.Empty,
        });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var seedCompletedWorkDocumentation = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{created.OrderId}/seed-complete-foreman-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedCompletedWorkDocumentation.StatusCode);

        var generateGeneratedWorkDocumentation = await GenerateGeneratedWorkDocumentationPdf(coordinatorClient, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, generateGeneratedWorkDocumentation.StatusCode);
        var approveWorkDocumentation = await ApproveWorkDocumentation(coordinatorClient, created.OrderId);
        Assert.Equal(HttpStatusCode.OK, approveWorkDocumentation.StatusCode);

        var manifestBeforeSealResponse = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/documents");
        Assert.Equal(HttpStatusCode.OK, manifestBeforeSealResponse.StatusCode);
        var manifestBeforeSeal = await manifestBeforeSealResponse.Content.ReadFromJsonAsync<OrderDocumentsManifestResponse>();
        Assert.NotNull(manifestBeforeSeal);
        var activeGeneratedWorkDocumentation = Assert.Single(manifestBeforeSeal.Items, item => item.Category == "workDocumentation");
        Assert.Equal("work-documentation-generated", activeGeneratedWorkDocumentation.DocumentKey);
        Assert.Equal("generatedWorkDocumentationPdf", activeGeneratedWorkDocumentation.DownloadKind);
        Assert.Equal("PDF finalny dokumentacji prac terenowego", activeGeneratedWorkDocumentation.Title);
        Assert.Equal($"dokumentacja-prac-{created.OrderNumber}.pdf", activeGeneratedWorkDocumentation.FileName);
        Assert.Equal("available", activeGeneratedWorkDocumentation.Status);

        var generateProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/generate", content: null);
        Assert.Equal(HttpStatusCode.OK, generateProtocol.StatusCode);

        var uploadFirstSignedProtocol = await UploadSignedModernizationProtocol(partnerClient, created.OrderId, "signed-first.pdf");
        Assert.Equal(HttpStatusCode.OK, uploadFirstSignedProtocol.StatusCode);
        var requestRevision = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/request-revision",
            new { coordinatorComment = "Prosze o czytelniejszy skan." });
        Assert.Equal(HttpStatusCode.OK, requestRevision.StatusCode);
        var uploadSecondSignedProtocol = await UploadSignedModernizationProtocol(partnerClient, created.OrderId, "signed-second.pdf");
        Assert.Equal(HttpStatusCode.OK, uploadSecondSignedProtocol.StatusCode);

        var approveSignedProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/approve", content: null);
        Assert.Equal(HttpStatusCode.OK, approveSignedProtocol.StatusCode);

        var markExecutionDone = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/MarkExecutionDone", content: null);
        Assert.Equal(HttpStatusCode.OK, markExecutionDone.StatusCode);

        var manifestResponse = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/documents");
        var manifestJson = await manifestResponse.Content.ReadAsStringAsync();
        Assert.True(
            manifestResponse.StatusCode == HttpStatusCode.OK,
            $"Documents manifest failed: {(int)manifestResponse.StatusCode} {manifestResponse.StatusCode} {manifestJson}");
        Assert.DoesNotContain("storedPath", manifestJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("downloadUrl", manifestJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(":\\", manifestJson, StringComparison.Ordinal);

        var manifest = await manifestResponse.Content.ReadFromJsonAsync<OrderDocumentsManifestResponse>();
        Assert.NotNull(manifest);
        Assert.Equal(created.OrderId, manifest.OrderId);
        Assert.Equal("Warszawa, ul. Dokumentowa 77", manifest.Location);
        Assert.Equal("2026-04-03", manifest.ExecutionDate);

        var oldTechnology = Assert.Single(manifest.Items, item => item.DocumentKey == "technical-old");
        Assert.Equal("specialist", oldTechnology.Category);
        Assert.Equal("old-tech.pdf", oldTechnology.FileName);
        Assert.Equal("available", oldTechnology.Status);
        Assert.Equal("technicalPdf", oldTechnology.DownloadKind);
        Assert.Equal("old", oldTechnology.Technology);
        Assert.Null(oldTechnology.SubmissionId);

        var newTechnology = Assert.Single(manifest.Items, item => item.DocumentKey == "technical-new");
        Assert.Equal("new-tech.pdf", newTechnology.FileName);
        Assert.Equal("new", newTechnology.Technology);

        var sealedWorkDocumentation = Assert.Single(manifest.Items, item => item.Category == "workDocumentation");
        Assert.Equal("work-documentation-sealed", sealedWorkDocumentation.DocumentKey);
        Assert.Equal("workDocumentation", sealedWorkDocumentation.Category);
        Assert.Equal("sealedWorkDocumentationPdf", sealedWorkDocumentation.DownloadKind);
        Assert.Equal("Finalny PDF dokumentacji prac", sealedWorkDocumentation.Title);
        Assert.Equal("available", sealedWorkDocumentation.Status);
        Assert.False(string.IsNullOrWhiteSpace(sealedWorkDocumentation.FileName));
        Assert.DoesNotContain(manifest.Items, item => item.DownloadKind == "generatedWorkDocumentationPdf");

        var generatedProtocol = Assert.Single(manifest.Items, item => item.DownloadKind == "modernizationProtocolPdf");
        Assert.Equal("modernizationProtocol", generatedProtocol.Category);
        Assert.Equal("modernization-protocol-generated", generatedProtocol.DocumentKey);
        Assert.Equal("Protokol Example demontaz", generatedProtocol.Title);
        Assert.Equal("available", generatedProtocol.Status);
        Assert.False(string.IsNullOrWhiteSpace(generatedProtocol.FileName));
        Assert.Null(generatedProtocol.SubmissionId);

        var signedProtocolPackage = Assert.Single(manifest.Items, item => item.DownloadKind == "signedModernizationProtocolPackage");
        Assert.Equal("modernizationProtocol", signedProtocolPackage.Category);
        Assert.Equal("modernization-protocol-signed-package", signedProtocolPackage.DocumentKey);
        Assert.Equal("signed-second.pdf", signedProtocolPackage.FileName);
        Assert.Equal("available", signedProtocolPackage.Status);
        Assert.Null(signedProtocolPackage.SubmissionId);
        Assert.DoesNotContain(manifest.Items, item => item.Category == "signedWorkDocumentation");

        var outsiderResponse = await outsiderCoordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/documents");
        Assert.Equal(HttpStatusCode.Forbidden, outsiderResponse.StatusCode);
    }

    private sealed record OrderDocumentsManifestResponse(
        Guid OrderId,
        string OrderNumber,
        string Location,
        string ExecutionDate,
        List<OrderDocumentManifestItemResponse> Items);

    private sealed record OrderDocumentManifestItemResponse(
        string DocumentKey,
        string Category,
        string Title,
        string? FileName,
        string Status,
        string? CreatedAt,
        string SourceRole,
        string DownloadKind,
        string? Technology,
        Guid? SubmissionId,
        Guid? AttachmentId);
}
