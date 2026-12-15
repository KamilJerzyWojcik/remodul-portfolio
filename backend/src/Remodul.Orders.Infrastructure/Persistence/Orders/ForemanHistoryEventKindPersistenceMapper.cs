using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class ForemanHistoryEventKindPersistenceMapper
{
    public static bool TryParse(string? value, out ForemanHistoryEventKind eventKind)
    {
        eventKind = value switch
        {
            "ForemanBeforeStarted" => ForemanHistoryEventKind.BeforeStarted,
            "ForemanBeforeSubmitted" => ForemanHistoryEventKind.BeforeSubmitted,
            "ForemanBeforePartnerDecided" => ForemanHistoryEventKind.BeforePartnerDecided,
            "ForemanDuringObjectUpserted" => ForemanHistoryEventKind.DuringObjectUpserted,
            "ForemanDuringObjectCancelled" => ForemanHistoryEventKind.DuringObjectCancelled,
            "ForemanDuringObjectCancellationRestored" => ForemanHistoryEventKind.DuringObjectCancellationRestored,
            "ForemanDuringObjectDeleted" => ForemanHistoryEventKind.DuringObjectDeleted,
            "ForemanDuringShotUpserted" => ForemanHistoryEventKind.DuringShotUpserted,
            "ForemanDuringCompleted" => ForemanHistoryEventKind.DuringCompleted,
            "ForemanDuringCroGasSaved" => ForemanHistoryEventKind.DuringCroGasSaved,
            "ForemanDuringCroGasCleared" => ForemanHistoryEventKind.DuringCroGasCleared,
            "ForemanAfterSubmitted" => ForemanHistoryEventKind.AfterSubmitted,
            "ForemanAfterPartnerDecided" => ForemanHistoryEventKind.AfterPartnerDecided,
            "ForemanAfterFinalized" => ForemanHistoryEventKind.AfterFinalized,
            "ForemanMediaInitRequested" => ForemanHistoryEventKind.MediaInitRequested,
            "ForemanMediaContentUploaded" => ForemanHistoryEventKind.MediaContentUploaded,
            "ForemanMediaCompleted" => ForemanHistoryEventKind.MediaCompleted,
            "ForemanMediaReplacementCompleted" => ForemanHistoryEventKind.MediaReplacementCompleted,
            "ForemanMediaArchived" => ForemanHistoryEventKind.MediaArchived,
            "ForemanMediaTagsUpdated" => ForemanHistoryEventKind.MediaTagsUpdated,
            "ForemanIssueTowarReported" => ForemanHistoryEventKind.IssueTowarReported,
            "ForemanIssueScopeReported" => ForemanHistoryEventKind.IssueScopeReported,
            "ForemanIssueScopeDecided" => ForemanHistoryEventKind.IssueScopeDecided,
            "ForemanAdditionalNoteAdded" => ForemanHistoryEventKind.AdditionalNoteAdded,
            "ForemanMobileSyncMutationApplied" => ForemanHistoryEventKind.MobileSyncMutationApplied,
            _ => default,
        };

        return value is
            "ForemanBeforeStarted"
            or "ForemanBeforeSubmitted"
            or "ForemanBeforePartnerDecided"
            or "ForemanDuringObjectUpserted"
            or "ForemanDuringObjectCancelled"
            or "ForemanDuringObjectCancellationRestored"
            or "ForemanDuringObjectDeleted"
            or "ForemanDuringShotUpserted"
            or "ForemanDuringCompleted"
            or "ForemanDuringCroGasSaved"
            or "ForemanDuringCroGasCleared"
            or "ForemanAfterSubmitted"
            or "ForemanAfterPartnerDecided"
            or "ForemanAfterFinalized"
            or "ForemanMediaInitRequested"
            or "ForemanMediaContentUploaded"
            or "ForemanMediaCompleted"
            or "ForemanMediaReplacementCompleted"
            or "ForemanMediaArchived"
            or "ForemanMediaTagsUpdated"
            or "ForemanIssueTowarReported"
            or "ForemanIssueScopeReported"
            or "ForemanIssueScopeDecided"
            or "ForemanAdditionalNoteAdded"
            or "ForemanMobileSyncMutationApplied";
    }

    public static string ToWire(ForemanHistoryEventKind eventKind)
        => eventKind switch
        {
            ForemanHistoryEventKind.BeforeStarted => "ForemanBeforeStarted",
            ForemanHistoryEventKind.BeforeSubmitted => "ForemanBeforeSubmitted",
            ForemanHistoryEventKind.BeforePartnerDecided => "ForemanBeforePartnerDecided",
            ForemanHistoryEventKind.DuringObjectUpserted => "ForemanDuringObjectUpserted",
            ForemanHistoryEventKind.DuringObjectCancelled => "ForemanDuringObjectCancelled",
            ForemanHistoryEventKind.DuringObjectCancellationRestored => "ForemanDuringObjectCancellationRestored",
            ForemanHistoryEventKind.DuringObjectDeleted => "ForemanDuringObjectDeleted",
            ForemanHistoryEventKind.DuringShotUpserted => "ForemanDuringShotUpserted",
            ForemanHistoryEventKind.DuringCompleted => "ForemanDuringCompleted",
            ForemanHistoryEventKind.DuringCroGasSaved => "ForemanDuringCroGasSaved",
            ForemanHistoryEventKind.DuringCroGasCleared => "ForemanDuringCroGasCleared",
            ForemanHistoryEventKind.AfterSubmitted => "ForemanAfterSubmitted",
            ForemanHistoryEventKind.AfterPartnerDecided => "ForemanAfterPartnerDecided",
            ForemanHistoryEventKind.AfterFinalized => "ForemanAfterFinalized",
            ForemanHistoryEventKind.MediaInitRequested => "ForemanMediaInitRequested",
            ForemanHistoryEventKind.MediaContentUploaded => "ForemanMediaContentUploaded",
            ForemanHistoryEventKind.MediaCompleted => "ForemanMediaCompleted",
            ForemanHistoryEventKind.MediaReplacementCompleted => "ForemanMediaReplacementCompleted",
            ForemanHistoryEventKind.MediaArchived => "ForemanMediaArchived",
            ForemanHistoryEventKind.MediaTagsUpdated => "ForemanMediaTagsUpdated",
            ForemanHistoryEventKind.IssueTowarReported => "ForemanIssueTowarReported",
            ForemanHistoryEventKind.IssueScopeReported => "ForemanIssueScopeReported",
            ForemanHistoryEventKind.IssueScopeDecided => "ForemanIssueScopeDecided",
            ForemanHistoryEventKind.AdditionalNoteAdded => "ForemanAdditionalNoteAdded",
            ForemanHistoryEventKind.MobileSyncMutationApplied => "ForemanMobileSyncMutationApplied",
            _ => string.Empty,
        };

    public static bool IsForemanWireEvent(string? value)
        => value?.StartsWith("Foreman", StringComparison.Ordinal) == true;
}
