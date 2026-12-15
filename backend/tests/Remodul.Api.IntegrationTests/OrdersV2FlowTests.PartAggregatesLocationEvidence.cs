using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Specialist_can_upload_replace_download_and_delete_aggregate_location_evidence()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var orderId = await CreateDraftOrder(
            specialistClient,
            seeded,
            "SAP-AGGREGATES-EVIDENCE-1",
            "Warszawa, ul. Agregatowa 1");

        var submitMinimum = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var uploadPhoto = await UploadAggregatesLocationEvidence(
            specialistClient,
            orderId,
            "lokalizacja-agregatow.jpg",
            "image/jpeg",
            [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        Assert.Equal(HttpStatusCode.OK, uploadPhoto.StatusCode);

        var detailsAfterPhoto = await specialistClient.GetFromJsonAsync<JsonObject>($"/api/orders-v2/orders/{orderId}");
        Assert.NotNull(detailsAfterPhoto);
        var technicalAfterPhoto = detailsAfterPhoto["stageData"]?["dataCollection"]?["specialistTechnical"];
        var photoPath = technicalAfterPhoto?["aggregatesLocationAttachmentStoredPath"]?.GetValue<string>();
        Assert.False(string.IsNullOrWhiteSpace(photoPath));
        Assert.True(File.Exists(photoPath));
        Assert.Matches(@"^lokalizacja-agregatow_\d{17}\.jpg$", Path.GetFileName(photoPath));
        Assert.Equal(
            "lokalizacja-agregatow.jpg",
            technicalAfterPhoto?["aggregatesLocationAttachmentFileName"]?.GetValue<string>());
        Assert.Equal(
            "image/jpeg",
            technicalAfterPhoto?["aggregatesLocationAttachmentContentType"]?.GetValue<string>());

        var uploadPdf = await UploadAggregatesLocationEvidence(
            specialistClient,
            orderId,
            "lokalizacja-agregatow.pdf",
            "application/pdf",
            "%PDF-1.4\n%%EOF"u8.ToArray());
        Assert.Equal(HttpStatusCode.OK, uploadPdf.StatusCode);

        var detailsAfterPdf = await specialistClient.GetFromJsonAsync<JsonObject>($"/api/orders-v2/orders/{orderId}");
        Assert.NotNull(detailsAfterPdf);
        var technicalAfterPdf = detailsAfterPdf["stageData"]?["dataCollection"]?["specialistTechnical"];
        var pdfPath = technicalAfterPdf?["aggregatesLocationAttachmentStoredPath"]?.GetValue<string>();
        Assert.False(string.IsNullOrWhiteSpace(pdfPath));
        Assert.NotEqual(photoPath, pdfPath);
        Assert.False(File.Exists(photoPath!));
        Assert.True(File.Exists(pdfPath));
        Assert.Matches(@"^lokalizacja-agregatow_\d{17}\.pdf$", Path.GetFileName(pdfPath));

        var download = await specialistClient.GetAsync(
            $"/api/orders-v2/orders/{orderId}/technical-evidence/aggregates-location");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("application/pdf", download.Content.Headers.ContentType?.MediaType);
        Assert.Equal("lokalizacja-agregatow.pdf", download.Content.Headers.ContentDisposition?.FileName?.Trim('"'));
        Assert.NotEmpty(await download.Content.ReadAsByteArrayAsync());

        var delete = await specialistClient.DeleteAsync(
            $"/api/orders-v2/orders/{orderId}/technical-evidence/aggregates-location");
        Assert.Equal(HttpStatusCode.OK, delete.StatusCode);
        Assert.False(File.Exists(pdfPath!));

        var detailsAfterDelete = await specialistClient.GetFromJsonAsync<JsonObject>($"/api/orders-v2/orders/{orderId}");
        Assert.NotNull(detailsAfterDelete);
        var technicalAfterDelete = detailsAfterDelete["stageData"]?["dataCollection"]?["specialistTechnical"];
        Assert.True(string.IsNullOrWhiteSpace(
            technicalAfterDelete?["aggregatesLocationAttachmentStoredPath"]?.GetValue<string>()));
        Assert.True(string.IsNullOrWhiteSpace(
            technicalAfterDelete?["aggregatesLocationAttachmentFileName"]?.GetValue<string>()));
        Assert.True(string.IsNullOrWhiteSpace(
            technicalAfterDelete?["aggregatesLocationAttachmentContentType"]?.GetValue<string>()));

        var downloadAfterDelete = await specialistClient.GetAsync(
            $"/api/orders-v2/orders/{orderId}/technical-evidence/aggregates-location");
        Assert.Equal(HttpStatusCode.NotFound, downloadAfterDelete.StatusCode);
    }

    [Fact]
    public async Task Aggregate_location_evidence_rejects_invalid_file_type_and_non_specialist_actor()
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
            "SAP-AGGREGATES-EVIDENCE-2",
            "Warszawa, ul. Agregatowa 2");

        var submitMinimum = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var invalidType = await UploadAggregatesLocationEvidence(
            specialistClient,
            orderId,
            "lokalizacja-agregatow.txt",
            "text/plain",
            "plain text"u8.ToArray());
        Assert.Equal(HttpStatusCode.BadRequest, invalidType.StatusCode);
        var invalidPayload = await invalidType.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(invalidPayload);
        Assert.Contains(invalidPayload.FieldErrors ?? [], x => x.Field == "file");

        var coordinatorUpload = await UploadAggregatesLocationEvidence(
            coordinatorClient,
            orderId,
            "lokalizacja-agregatow.png",
            "image/png",
            [0x89, 0x50, 0x4E, 0x47]);
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorUpload.StatusCode);
    }

    private static async Task<HttpResponseMessage> UploadAggregatesLocationEvidence(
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
            $"/api/orders-v2/orders/{orderId}/technical-evidence/aggregates-location",
            multipart);
    }
}
