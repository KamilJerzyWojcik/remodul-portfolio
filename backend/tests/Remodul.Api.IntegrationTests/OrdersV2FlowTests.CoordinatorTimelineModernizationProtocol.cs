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

// Slice 5b — projection of the modernization protocol state into the
// coordinator timeline executionSnapshot. The frontend reads this snapshot
// to render the new "Protokol Example demontaz" section and pick the right
// CTA (generate vs regenerate vs approve).
public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Coordinator_timeline_modernization_protocol_state_is_not_generated_when_no_history()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-PROTO-NOT-GEN");

        var payload = await GetTimelinePayload(coordinatorClient, orderId);
        var protocol = payload["executionSnapshot"]!["modernizationProtocol"]!.AsObject();

        Assert.Equal("not-generated", protocol["state"]!.GetValue<string>());
        Assert.Null(protocol["generatedFileName"]?.GetValue<string?>());
        Assert.Null(protocol["signedFileName"]?.GetValue<string?>());
        Assert.Null(protocol["approvedAtUtc"]?.GetValue<string?>());
    }

    [Fact]
    public async Task Coordinator_timeline_modernization_protocol_state_is_awaiting_signature_after_generate()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-PROTO-GEN");
        await SeedModernizationProtocolHistory(orderId, hasSignedSubmission: false, reviewStatus: null);

        var payload = await GetTimelinePayload(coordinatorClient, orderId);
        var protocol = payload["executionSnapshot"]!["modernizationProtocol"]!.AsObject();

        Assert.Equal("awaiting-signature", protocol["state"]!.GetValue<string>());
        Assert.Equal("protokol.pdf", protocol["generatedFileName"]!.GetValue<string>());
        Assert.False(string.IsNullOrWhiteSpace(protocol["generatedAtUtc"]!.GetValue<string>()));
        Assert.Null(protocol["signedFileName"]?.GetValue<string?>());
    }

    [Fact]
    public async Task Coordinator_timeline_modernization_protocol_state_is_signed_pending_review_after_partner_upload()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-PROTO-PENDING");
        await SeedModernizationProtocolHistory(
            orderId,
            hasSignedSubmission: true,
            reviewStatus: ModernizationProtocolVocabulary.ReviewStatusPending);

        var payload = await GetTimelinePayload(coordinatorClient, orderId);
        var protocol = payload["executionSnapshot"]!["modernizationProtocol"]!.AsObject();

        Assert.Equal("signed-pending-review", protocol["state"]!.GetValue<string>());
        Assert.Equal("protokol.pdf", protocol["generatedFileName"]!.GetValue<string>());
        Assert.Equal("signed.pdf", protocol["signedFileName"]!.GetValue<string>());
        Assert.False(string.IsNullOrWhiteSpace(protocol["signedSubmittedAtUtc"]!.GetValue<string>()));
        Assert.Null(protocol["approvedAtUtc"]?.GetValue<string?>());
    }

    [Fact]
    public async Task Coordinator_timeline_modernization_protocol_state_is_approved_after_coordinator_approves()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateReadyForCoordinatorOrder(specialistClient, seeded, sapNumber: "SAP-PROTO-APPROVED");
        await SeedModernizationProtocolHistory(
            orderId,
            hasSignedSubmission: true,
            reviewStatus: ModernizationProtocolVocabulary.ReviewStatusApproved);

        var payload = await GetTimelinePayload(coordinatorClient, orderId);
        var protocol = payload["executionSnapshot"]!["modernizationProtocol"]!.AsObject();

        Assert.Equal("approved", protocol["state"]!.GetValue<string>());
        Assert.Equal("signed.pdf", protocol["signedFileName"]!.GetValue<string>());
        Assert.False(string.IsNullOrWhiteSpace(protocol["approvedAtUtc"]!.GetValue<string>()));
        Assert.Equal(
            protocol["approvedAtUtc"]!.GetValue<string>(),
            protocol["lastUpdatedAtUtc"]!.GetValue<string>());
    }

    private async Task<JsonObject> GetTimelinePayload(HttpClient coordinatorClient, Guid orderId)
    {
        var response = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{orderId}/coordinator-timeline");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<JsonObject>();
        Assert.NotNull(payload);
        return payload!;
    }

    private async Task SeedModernizationProtocolHistory(Guid orderId, bool hasSignedSubmission, string? reviewStatus)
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
