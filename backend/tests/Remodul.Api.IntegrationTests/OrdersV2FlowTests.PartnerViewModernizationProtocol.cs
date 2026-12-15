using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

// Slice 6 — partner-view projection of the modernization protocol state.
// Mirrors Slice 5b's coordinator snapshot test but checks the
// /partner-view endpoint that feeds the PWA.
public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Partner_view_modernization_protocol_state_is_not_generated_when_no_history()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        var protocol = await GetPartnerProtocolSnapshot(partnerClient, orderId);

        Assert.Equal("not-generated", protocol["state"]!.GetValue<string>());
        Assert.False(protocol["canUploadSigned"]!.GetValue<bool>());
        Assert.Null(protocol["generatedAtUtc"]?.GetValue<string?>());
        Assert.Null(protocol["signedFileName"]?.GetValue<string?>());
    }

    [Fact]
    public async Task Partner_view_modernization_protocol_state_is_awaiting_signature_after_generate()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);
        await SeedPartnerProtocolHistory(orderId, hasSignedSubmission: false, reviewStatus: null);

        var protocol = await GetPartnerProtocolSnapshot(partnerClient, orderId);

        Assert.Equal("awaiting-signature", protocol["state"]!.GetValue<string>());
        Assert.True(protocol["canUploadSigned"]!.GetValue<bool>());
        Assert.False(string.IsNullOrWhiteSpace(protocol["generatedAtUtc"]!.GetValue<string>()));
        Assert.Null(protocol["signedFileName"]?.GetValue<string?>());
    }

    [Fact]
    public async Task Partner_view_modernization_protocol_state_is_signed_pending_review_after_partner_upload()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);
        await SeedPartnerProtocolHistory(
            orderId,
            hasSignedSubmission: true,
            reviewStatus: ModernizationProtocolVocabulary.ReviewStatusPending);

        var protocol = await GetPartnerProtocolSnapshot(partnerClient, orderId);

        Assert.Equal("signed-pending-review", protocol["state"]!.GetValue<string>());
        Assert.False(protocol["canUploadSigned"]!.GetValue<bool>());
        Assert.Equal("signed.pdf", protocol["signedFileName"]!.GetValue<string>());
        Assert.False(string.IsNullOrWhiteSpace(protocol["signedSubmittedAtUtc"]!.GetValue<string>()));
    }

    [Fact]
    public async Task Partner_view_modernization_protocol_state_is_approved_after_coordinator_approves()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var partnerClient = await Login(seeded.PartnerLogin, "HASLO-PARTNER");

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);
        await SeedPartnerProtocolHistory(
            orderId,
            hasSignedSubmission: true,
            reviewStatus: ModernizationProtocolVocabulary.ReviewStatusApproved);

        var protocol = await GetPartnerProtocolSnapshot(partnerClient, orderId);

        Assert.Equal("approved", protocol["state"]!.GetValue<string>());
        Assert.False(protocol["canUploadSigned"]!.GetValue<bool>());
        Assert.False(string.IsNullOrWhiteSpace(protocol["approvedAtUtc"]!.GetValue<string>()));
        Assert.Equal(
            protocol["approvedAtUtc"]!.GetValue<string>(),
            protocol["lastUpdatedAtUtc"]!.GetValue<string>());
    }

    private async Task<JsonObject> GetPartnerProtocolSnapshot(HttpClient partnerClient, Guid orderId)
    {
        var response = await partnerClient.GetAsync($"/api/orders-v2/orders/{orderId}/partner-view");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(payload);
        var protocol = payload!["modernizationProtocol"]!.AsObject();
        return protocol;
    }

    private async Task SeedPartnerProtocolHistory(Guid orderId, bool hasSignedSubmission, string? reviewStatus)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var generatedAt = DateTimeOffset.UtcNow.AddMinutes(-30);
        var signedAt = DateTimeOffset.UtcNow.AddMinutes(-15);
        var approvedAt = DateTimeOffset.UtcNow.AddMinutes(-5);

        object? signedSubmission = hasSignedSubmission
            ? new
            {
                submissionId = Guid.NewGuid().ToString("N"),
                fileName = "signed.pdf",
                storedPath = $"orders/{orderId}/signed-modernization-protocol/signed.pdf",
                submittedAtUtc = signedAt.ToString("O"),
                submittedByAccountId = (string?)null,
                reviewStatus,
                approvedAtUtc = string.Equals(reviewStatus, ModernizationProtocolVocabulary.ReviewStatusApproved, StringComparison.Ordinal)
                    ? approvedAt.ToString("O")
                    : null,
                approvedByAccountId = (string?)null,
            }
            : null;

        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = generatedAt,
            EventType = ModernizationProtocolVocabulary.HistoryEventType,
            ActorRole = "Koordynator",
            ActorAccountId = null,
            PayloadJson = JsonSerializer.Serialize(new
            {
                generated = new
                {
                    fileName = "protokol.pdf",
                    storedPath = $"orders/{orderId}/generated-modernization-protocol/protokol.pdf",
                    generatedAtUtc = generatedAt.ToString("O"),
                    generatedByAccountId = (string?)null,
                },
                signedSubmission,
            }),
        });

        await db.SaveChangesAsync();
    }
}
