using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class ForemanHistoryEventKindTests
{
    [Fact]
    public void Foreman_history_event_kind_is_domain_only()
    {
        var expectedKinds = new[]
        {
            ForemanHistoryEventKind.BeforeStarted,
            ForemanHistoryEventKind.BeforeSubmitted,
            ForemanHistoryEventKind.BeforePartnerDecided,
            ForemanHistoryEventKind.DuringObjectUpserted,
            ForemanHistoryEventKind.DuringObjectCancelled,
            ForemanHistoryEventKind.DuringObjectCancellationRestored,
            ForemanHistoryEventKind.DuringObjectDeleted,
            ForemanHistoryEventKind.DuringShotUpserted,
            ForemanHistoryEventKind.DuringCompleted,
            ForemanHistoryEventKind.DuringCroGasSaved,
            ForemanHistoryEventKind.DuringCroGasCleared,
            ForemanHistoryEventKind.AfterSubmitted,
            ForemanHistoryEventKind.AfterPartnerDecided,
            ForemanHistoryEventKind.AfterFinalized,
            ForemanHistoryEventKind.MediaInitRequested,
            ForemanHistoryEventKind.MediaContentUploaded,
            ForemanHistoryEventKind.MediaCompleted,
            ForemanHistoryEventKind.MediaReplacementCompleted,
            ForemanHistoryEventKind.MediaArchived,
            ForemanHistoryEventKind.MediaTagsUpdated,
            ForemanHistoryEventKind.IssueTowarReported,
            ForemanHistoryEventKind.IssueScopeReported,
            ForemanHistoryEventKind.IssueScopeDecided,
            ForemanHistoryEventKind.AdditionalNoteAdded,
            ForemanHistoryEventKind.MobileSyncMutationApplied,
        };

        Assert.Equal(expectedKinds, Enum.GetValues<ForemanHistoryEventKind>());
    }
}
