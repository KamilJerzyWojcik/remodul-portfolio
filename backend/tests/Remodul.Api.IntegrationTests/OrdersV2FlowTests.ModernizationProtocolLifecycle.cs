using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace Remodul.Api.IntegrationTests;

// Slice 3 happy path + authorization for the modernization protocol
// lifecycle: generate -> partner upload signed -> coordinator approve.
public sealed partial class OrdersV2FlowTests
{
    private const string MinimalPdfBytes = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000054 00000 n \n0000000101 00000 n \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n156\n%%EOF\n";

    [Fact]
    public async Task Modernization_protocol_lifecycle_generate_upload_approve_returns_ok_per_step()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        // 1. Coordinator generates the protocol PDF.
        var generateResponse = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, generateResponse.StatusCode);

        // 2. Partner uploads a signed PDF.
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var pdfContent = new ByteArrayContent(Encoding.ASCII.GetBytes(MinimalPdfBytes));
        pdfContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        using var form = new MultipartFormDataContent
        {
            { pdfContent, "file", "signed.pdf" },
        };
        var uploadResponse = await partnerClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/upload-signed",
            form);
        Assert.Equal(HttpStatusCode.OK, uploadResponse.StatusCode);
        var uploadPayload = await uploadResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("pending", uploadPayload.GetProperty("reviewStatus").GetString());

        // 3. Coordinator approves the signed submission.
        var approveResponse = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/approve",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approveResponse.StatusCode);
        var approvePayload = await approveResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("approved", approvePayload.GetProperty("reviewStatus").GetString());
    }

    [Fact]
    public async Task Modernization_protocol_upload_signed_forbidden_for_non_partner()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        // Generate first so the upload path is otherwise valid.
        var generateResponse = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, generateResponse.StatusCode);

        // Coordinator (not Partner) cannot upload.
        using var pdfContent = new ByteArrayContent(Encoding.ASCII.GetBytes(MinimalPdfBytes));
        pdfContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        using var form = new MultipartFormDataContent
        {
            { pdfContent, "file", "signed.pdf" },
        };
        var response = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/upload-signed",
            form);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Modernization_protocol_upload_signed_conflict_when_not_generated()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var pdfContent = new ByteArrayContent(Encoding.ASCII.GetBytes(MinimalPdfBytes));
        pdfContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        using var form = new MultipartFormDataContent
        {
            { pdfContent, "file", "signed.pdf" },
        };
        var response = await partnerClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/upload-signed",
            form);
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Modernization_protocol_approve_forbidden_for_non_coordinator()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);

        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        using var pdfContent = new ByteArrayContent(Encoding.ASCII.GetBytes(MinimalPdfBytes));
        pdfContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        using var form = new MultipartFormDataContent { { pdfContent, "file", "signed.pdf" } };
        await partnerClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/upload-signed", form);

        // Partner cannot approve (only coordinator can).
        var response = await partnerClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/approve",
            content: null);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }
}
