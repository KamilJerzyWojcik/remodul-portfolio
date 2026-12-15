using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Specialist_can_upload_download_delete_additional_technical_attachments_and_manifest_lists_them_without_storage_paths()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateDraftOrder(
            specialistClient,
            seeded,
            "SAP-ADDITIONAL-TECH-1",
            "Warszawa, ul. Zalacznikowa 1");

        var submitMinimum = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var uploadFirst = await UploadAdditionalTechnicalAttachment(
            specialistClient,
            orderId,
            "zdjecie-miejsca.png",
            "image/png",
            [0x89, 0x50, 0x4E, 0x47]);
        Assert.Equal(HttpStatusCode.OK, uploadFirst.StatusCode);

        var uploadSecond = await UploadAdditionalTechnicalAttachment(
            specialistClient,
            orderId,
            "notatka-techniczna.pdf",
            "application/pdf",
            "%PDF-1.4\n%%EOF"u8.ToArray());
        Assert.Equal(HttpStatusCode.OK, uploadSecond.StatusCode);

        var detailsResponse = await specialistClient.GetAsync($"/api/orders-v2/orders/{orderId}");
        var detailsJson = await detailsResponse.Content.ReadAsStringAsync();
        Assert.Equal(HttpStatusCode.OK, detailsResponse.StatusCode);

        var details = JsonNode.Parse(detailsJson) as JsonObject;
        Assert.NotNull(details);
        var attachments = details["stageData"]?["dataCollection"]?["specialistTechnical"]?["additionalTechnicalAttachments"] as JsonArray;
        Assert.NotNull(attachments);
        Assert.Equal(2, attachments.Count);
        Assert.All(attachments.OfType<JsonObject>(), attachment =>
        {
            Assert.False(attachment.ContainsKey("storedPath"));
        });

        var firstAttachment = Assert.IsType<JsonObject>(attachments[0]);
        var firstAttachmentId = Guid.Parse(firstAttachment["attachmentId"]!.GetValue<string>());
        Assert.Equal("zdjecie-miejsca.png", firstAttachment["fileName"]!.GetValue<string>());
        Assert.Equal("image/png", firstAttachment["contentType"]!.GetValue<string>());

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
            itemsToWarehouse = "",
            additionalInformation = "Koordynator na miejscu",
        });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var manifestResponse = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/documents");
        var manifestJson = await manifestResponse.Content.ReadAsStringAsync();
        Assert.Equal(HttpStatusCode.OK, manifestResponse.StatusCode);
        Assert.DoesNotContain("storedPath", manifestJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("downloadUrl", manifestJson, StringComparison.OrdinalIgnoreCase);

        var manifest = await manifestResponse.Content.ReadFromJsonAsync<OrderDocumentsManifestResponse>();
        Assert.NotNull(manifest);
        var additionalItem = Assert.Single(manifest.Items, item => item.DocumentKey == $"technical-additional-{firstAttachmentId:N}");
        Assert.Equal("specialist", additionalItem.Category);
        Assert.Equal("technicalAdditionalAttachment", additionalItem.DownloadKind);
        Assert.Equal(firstAttachmentId, additionalItem.AttachmentId);
        Assert.Equal("zdjecie-miejsca.png", additionalItem.FileName);
        Assert.Equal("available", additionalItem.Status);

        var download = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{orderId}/technical-evidence/additional-files/{firstAttachmentId}");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("image/png", download.Content.Headers.ContentType?.MediaType);
        Assert.Equal("zdjecie-miejsca.png", download.Content.Headers.ContentDisposition?.FileName?.Trim('"'));

        var delete = await specialistClient.DeleteAsync(
            $"/api/orders-v2/orders/{orderId}/technical-evidence/additional-files/{firstAttachmentId}");
        Assert.Equal(HttpStatusCode.OK, delete.StatusCode);

        var detailsAfterDelete = await specialistClient.GetFromJsonAsync<JsonObject>($"/api/orders-v2/orders/{orderId}");
        var afterDeleteAttachments = detailsAfterDelete?["stageData"]?["dataCollection"]?["specialistTechnical"]?["additionalTechnicalAttachments"] as JsonArray;
        Assert.NotNull(afterDeleteAttachments);
        var remaining = Assert.Single(afterDeleteAttachments);
        Assert.Equal("notatka-techniczna.pdf", remaining?["fileName"]?.GetValue<string>());

        var downloadAfterDelete = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{orderId}/technical-evidence/additional-files/{firstAttachmentId}");
        Assert.Equal(HttpStatusCode.NotFound, downloadAfterDelete.StatusCode);
    }

    [Fact]
    public async Task Additional_technical_attachments_reject_invalid_file_limit_and_non_specialist_actor()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var orderId = await CreateDraftOrder(
            specialistClient,
            seeded,
            "SAP-ADDITIONAL-TECH-2",
            "Warszawa, ul. Zalacznikowa 2");

        var submitMinimum = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var invalidType = await UploadAdditionalTechnicalAttachment(
            specialistClient,
            orderId,
            "notatka.txt",
            "text/plain",
            "plain text"u8.ToArray());
        Assert.Equal(HttpStatusCode.BadRequest, invalidType.StatusCode);

        var coordinatorUpload = await UploadAdditionalTechnicalAttachment(
            coordinatorClient,
            orderId,
            "koordynator.png",
            "image/png",
            [0x89, 0x50, 0x4E, 0x47]);
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorUpload.StatusCode);

        for (var index = 1; index <= 10; index++)
        {
            var upload = await UploadAdditionalTechnicalAttachment(
                specialistClient,
                orderId,
                $"zalacznik-{index}.jpg",
                "image/jpeg",
                [0xFF, 0xD8, 0xFF, 0xE0]);
            Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        }

        var overLimit = await UploadAdditionalTechnicalAttachment(
            specialistClient,
            orderId,
            "zalacznik-11.jpg",
            "image/jpeg",
            [0xFF, 0xD8, 0xFF, 0xE0]);
        Assert.Equal(HttpStatusCode.BadRequest, overLimit.StatusCode);
        var overLimitPayload = await overLimit.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(overLimitPayload);
        Assert.Contains(overLimitPayload.FieldErrors ?? [], x => x.Field == "file");
    }

    private static async Task<HttpResponseMessage> UploadAdditionalTechnicalAttachment(
        HttpClient client,
        Guid orderId,
        string fileName,
        string contentType,
        byte[] bytes)
    {
        using var multipart = new MultipartFormDataContent();
        using var fileContent = new ByteArrayContent(bytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        multipart.Add(fileContent, "file", fileName);
        return await client.PostAsync(
            $"/api/orders-v2/orders/{orderId}/technical-evidence/additional-files",
            multipart);
    }
}
