using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.UnitTests;

public sealed class ForemanHistoryEventKindPersistenceMapperTests
{
    [Theory]
    [InlineData(ForemanHistoryEventKind.BeforeStarted, "ForemanBeforeStarted")]
    [InlineData(ForemanHistoryEventKind.BeforeSubmitted, "ForemanBeforeSubmitted")]
    [InlineData(ForemanHistoryEventKind.BeforePartnerDecided, "ForemanBeforePartnerDecided")]
    [InlineData(ForemanHistoryEventKind.DuringObjectUpserted, "ForemanDuringObjectUpserted")]
    [InlineData(ForemanHistoryEventKind.DuringShotUpserted, "ForemanDuringShotUpserted")]
    [InlineData(ForemanHistoryEventKind.DuringCompleted, "ForemanDuringCompleted")]
    [InlineData(ForemanHistoryEventKind.DuringCroGasSaved, "ForemanDuringCroGasSaved")]
    [InlineData(ForemanHistoryEventKind.DuringCroGasCleared, "ForemanDuringCroGasCleared")]
    [InlineData(ForemanHistoryEventKind.AfterSubmitted, "ForemanAfterSubmitted")]
    [InlineData(ForemanHistoryEventKind.AfterPartnerDecided, "ForemanAfterPartnerDecided")]
    [InlineData(ForemanHistoryEventKind.AfterFinalized, "ForemanAfterFinalized")]
    [InlineData(ForemanHistoryEventKind.MediaInitRequested, "ForemanMediaInitRequested")]
    [InlineData(ForemanHistoryEventKind.MediaContentUploaded, "ForemanMediaContentUploaded")]
    [InlineData(ForemanHistoryEventKind.MediaCompleted, "ForemanMediaCompleted")]
    [InlineData(ForemanHistoryEventKind.MediaReplacementCompleted, "ForemanMediaReplacementCompleted")]
    [InlineData(ForemanHistoryEventKind.MediaArchived, "ForemanMediaArchived")]
    [InlineData(ForemanHistoryEventKind.MediaTagsUpdated, "ForemanMediaTagsUpdated")]
    [InlineData(ForemanHistoryEventKind.IssueTowarReported, "ForemanIssueTowarReported")]
    [InlineData(ForemanHistoryEventKind.IssueScopeReported, "ForemanIssueScopeReported")]
    [InlineData(ForemanHistoryEventKind.IssueScopeDecided, "ForemanIssueScopeDecided")]
    [InlineData(ForemanHistoryEventKind.MobileSyncMutationApplied, "ForemanMobileSyncMutationApplied")]
    public void Mapper_roundtrips_foreman_history_event_kind(ForemanHistoryEventKind kind, string wire)
    {
        Assert.Equal(wire, ForemanHistoryEventKindPersistenceMapper.ToWire(kind));

        Assert.True(ForemanHistoryEventKindPersistenceMapper.TryParse(wire, out var parsed));
        Assert.Equal(kind, parsed);
    }

    [Fact]
    public void Mapper_rejects_unknown_event_kind()
    {
        Assert.False(ForemanHistoryEventKindPersistenceMapper.TryParse("OrderCreated", out _));
        Assert.Equal(string.Empty, ForemanHistoryEventKindPersistenceMapper.ToWire((ForemanHistoryEventKind)999));
    }

    [Theory]
    [InlineData("ForemanFutureEvent", true)]
    [InlineData("ForemanMediaCompleted", true)]
    [InlineData("OrderCreated", false)]
    [InlineData(null, false)]
    public void Mapper_identifies_foreman_wire_event_family(string? wire, bool expected)
    {
        Assert.Equal(expected, ForemanHistoryEventKindPersistenceMapper.IsForemanWireEvent(wire));
    }
}
