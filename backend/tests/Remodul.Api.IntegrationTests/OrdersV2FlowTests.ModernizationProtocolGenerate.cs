using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Remodul.Api.IntegrationTests;

// Integration coverage for Slice 1 of the Modernization Protocol feature:
// POST /api/orders-v2/orders/{orderId}/modernization-protocol/generate.
//
// What this guards:
// - Coordinator can trigger the generate command end-to-end through the
//   MediatR pipeline -> EF handler -> source builder -> HTML renderer ->
//   PDF renderer -> document storage.
// - Non-coordinator actors are forbidden (Forbidden / 403).
// - Unknown order returns NotFound / 404.
//
// What's intentionally not asserted in Slice 1 (later slices):
// - Per-object marker resolution (Stays/Transport/Performed/NotOnSite)
// - modernizationProtocol JSON metadata in order projection
// - Stage gating (WRealizacji or WystawianieFaktury)
public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Modernization_protocol_generate_returns_ok_with_filename_for_coordinator()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        var response = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        var fileName = payload.GetProperty("fileName").GetString();
        var storedPath = payload.GetProperty("storedPath").GetString();
        var generatedAtUtc = payload.GetProperty("generatedAtUtc").GetString();

        Assert.False(string.IsNullOrWhiteSpace(fileName));
        Assert.EndsWith(".pdf", fileName!, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("protokol-example-demontaz", fileName!, StringComparison.OrdinalIgnoreCase);
        Assert.False(string.IsNullOrWhiteSpace(storedPath));
        Assert.Contains("generated-modernization-protocol", storedPath!, StringComparison.Ordinal);
        Assert.False(string.IsNullOrWhiteSpace(generatedAtUtc));
    }

    [Fact]
    public async Task Modernization_protocol_generate_forbidden_for_non_coordinator()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        using var workerClient = await Login(seeded.WorkerLogin, "HASLO6");
        var response = await workerClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Modernization_protocol_generate_not_found_for_unknown_order()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var unknownOrderId = Guid.NewGuid();

        var response = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{unknownOrderId}/modernization-protocol/generate",
            content: null);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Modernization_protocol_generate_returns_409_when_after_not_approved()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        // CreateRealtimeReadyOrder stops at "pending foreman before" — no
        // AfterPartnerDecided event exists yet, so the gate must block.
        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        var response = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("FOREMAN_AFTER_NOT_APPROVED", payload.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Modernization_protocol_generate_returns_409_when_work_documentation_is_not_approved()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateOrderWithApprovedAfterDecisionWithoutWorkDocumentationApproval(
            seeded,
            specialistClient,
            coordinatorClient);

        var response = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("WORK_DOCUMENTATION_NOT_READY_FOR_MODERNIZATION_PROTOCOL", payload.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Modernization_protocol_generate_returns_409_when_protocol_is_already_approved()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        var generate = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, generate.StatusCode);

        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");
        var upload = await UploadSignedModernizationProtocolPdf(partnerClient, orderId, "signed.pdf");
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);

        var approve = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/approve",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);

        var response = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/modernization-protocol/generate",
            content: null);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("MODERNIZATION_PROTOCOL_ALREADY_APPROVED", payload.GetProperty("code").GetString());
    }
}
