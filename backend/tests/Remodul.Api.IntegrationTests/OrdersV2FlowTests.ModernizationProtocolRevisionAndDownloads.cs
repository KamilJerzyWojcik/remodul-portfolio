using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace Remodul.Api.IntegrationTests;

// Slice 3b — revision command + download endpoints.
// Revision happy path: generate -> upload -> request-revision -> re-upload -> approve.
// Downloads: original PDF for coordinator and partner; signed PDF for coordinator only.
public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Modernization_protocol_revision_round_trip_lets_partner_resubmit_and_coordinator_approve()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        // Generate.
        var generate = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);

        // Partner uploads.
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var firstUpload = await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "first.pdf");
        Assert.Equal(HttpStatusCode.OK, firstUpload.StatusCode);

        // Coordinator requests revision with a comment.
        var revisionResponse = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/request-revision",
            new { coordinatorComment = "Niewyraźny podpis na stronie 2." });
        Assert.Equal(HttpStatusCode.OK, revisionResponse.StatusCode);
        var revisionPayload = await revisionResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("revision_requested", revisionPayload.GetProperty("reviewStatus").GetString());

        // Partner re-uploads.
        var secondUpload = await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "second.pdf");
        Assert.Equal(HttpStatusCode.OK, secondUpload.StatusCode);

        // Coordinator approves the re-upload.
        var approve = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/approve", content: null);
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);
        var approvePayload = await approve.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("approved", approvePayload.GetProperty("reviewStatus").GetString());
    }

    [Fact]
    public async Task Modernization_protocol_revision_rejects_empty_coordinator_comment()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "first.pdf");

        var response = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/request-revision",
            new { coordinatorComment = "   " });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Modernization_protocol_revision_forbidden_for_partner()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "first.pdf");

        var response = await partnerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/request-revision",
            new { coordinatorComment = "Nie zgadza sie podpis." });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Modernization_protocol_generated_pdf_download_returns_file_for_coordinator_and_partner()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);

        var coordinatorDownload = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/pdf");
        Assert.Equal(HttpStatusCode.OK, coordinatorDownload.StatusCode);
        Assert.Equal("application/pdf", coordinatorDownload.Content.Headers.ContentType?.MediaType);

        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var partnerDownload = await partnerClient.GetAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/pdf");
        Assert.Equal(HttpStatusCode.OK, partnerDownload.StatusCode);
        Assert.Equal("application/pdf", partnerDownload.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Modernization_protocol_signed_pdf_download_is_coordinator_only()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "first.pdf");

        var coordinatorDownload = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/signed-pdf");
        Assert.Equal(HttpStatusCode.OK, coordinatorDownload.StatusCode);
        Assert.Equal("application/pdf", coordinatorDownload.Content.Headers.ContentType?.MediaType);

        var packageDownload = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/signed-package");
        Assert.Equal(HttpStatusCode.OK, packageDownload.StatusCode);
        Assert.Equal("application/pdf", packageDownload.Content.Headers.ContentType?.MediaType);

        var partnerForbidden = await partnerClient.GetAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/signed-pdf");
        Assert.Equal(HttpStatusCode.Forbidden, partnerForbidden.StatusCode);
    }

    [Fact]
    public async Task Modernization_protocol_signed_upload_is_rejected_after_protocol_approval()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var upload = await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "first.pdf");
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var approve = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/approve", content: null);
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);

        var response = await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "second.pdf");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("MODERNIZATION_PROTOCOL_ALREADY_APPROVED", payload.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Modernization_protocol_signed_photo_package_download_returns_zip_for_coordinator()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var upload = await UploadSignedModernizationProtocolPhotos(
            partnerClient,
            orderId,
            "signed-page-1.jpg",
            "signed-page-2.png");
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var uploadPayload = await upload.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("photos", uploadPayload.GetProperty("kind").GetString());
        Assert.Equal(2, uploadPayload.GetProperty("filesCount").GetInt32());

        var packageDownload = await coordinatorClient.GetAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/signed-package");

        Assert.Equal(HttpStatusCode.OK, packageDownload.StatusCode);
        Assert.Equal("application/zip", packageDownload.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Modernization_protocol_signed_upload_rejects_mixed_pdf_and_photos()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");

        var response = await UploadSignedModernizationProtocolMixedTypes(partnerClient, orderId);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("VALIDATION_MODERNIZATION_PROTOCOL_BATCH_SHAPE", payload.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Modernization_protocol_signed_upload_rejects_more_than_fifty_photos()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var fileNames = Enumerable.Range(1, 51)
            .Select(index => $"signed-page-{index:00}.jpg")
            .ToArray();

        var response = await UploadSignedModernizationProtocolPhotos(partnerClient, orderId, fileNames);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("VALIDATION_FILE_COUNT", payload.GetProperty("code").GetString());
    }

    private static async Task<HttpResponseMessage> UploadSignedModernizationProtocolPdf(HttpClient client, Guid orderId, string fileName)
    {
        using var pdfContent = new ByteArrayContent(Encoding.ASCII.GetBytes(MinimalPdfBytes));
        pdfContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        using var form = new MultipartFormDataContent { { pdfContent, "file", fileName } };
        return await client.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/upload-signed", form);
    }
}
