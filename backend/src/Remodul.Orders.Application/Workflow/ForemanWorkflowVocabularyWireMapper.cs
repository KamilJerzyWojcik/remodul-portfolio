using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.Workflow;

public static class ForemanWorkflowVocabularyWireMapper
{
    public static string PhotoCaptureOperationWire => "photo_capture";

    public static bool IsPhotoCaptureOperation(string? value)
        => Normalize(value) == PhotoCaptureOperationWire;

    public static bool TryParseMediaContext(string? value, out ForemanMediaContext context)
    {
        context = Normalize(value) switch
        {
            "before" => ForemanMediaContext.Before,
            "during" => ForemanMediaContext.During,
            "during_cro" => ForemanMediaContext.DuringCro,
            "after" => ForemanMediaContext.After,
            "issue_towar" => ForemanMediaContext.IssueTowar,
            "issue_scope" => ForemanMediaContext.IssueScope,
            _ => default,
        };

        return Normalize(value) is "before" or "during" or "during_cro" or "after" or "issue_towar" or "issue_scope";
    }

    public static string ToWire(ForemanMediaContext context)
        => context switch
        {
            ForemanMediaContext.Before => "before",
            ForemanMediaContext.During => "during",
            ForemanMediaContext.DuringCro => "during_cro",
            ForemanMediaContext.After => "after",
            ForemanMediaContext.IssueTowar => "issue_towar",
            ForemanMediaContext.IssueScope => "issue_scope",
            _ => string.Empty,
        };

    public static bool IsMobileSyncPhotoContext(ForemanMediaContext context)
        => context is ForemanMediaContext.Before
            or ForemanMediaContext.During
            or ForemanMediaContext.DuringCro
            or ForemanMediaContext.After;

    public static bool TryParseShotKey(string? value, out ForemanShotKey shotKey)
    {
        shotKey = Normalize(value) switch
        {
            "front" => ForemanShotKey.Front,
            "left" => ForemanShotKey.Left,
            "right" => ForemanShotKey.Right,
            "back" => ForemanShotKey.Back,
            "nameplate" => ForemanShotKey.Nameplate,
            "scale_with_cylinder" => ForemanShotKey.ScaleWithCylinder,
            _ => default,
        };

        return Normalize(value) is "front" or "left" or "right" or "back" or "nameplate" or "scale_with_cylinder";
    }

    public static string ToWire(ForemanShotKey shotKey)
        => shotKey switch
        {
            ForemanShotKey.Front => "front",
            ForemanShotKey.Left => "left",
            ForemanShotKey.Right => "right",
            ForemanShotKey.Back => "back",
            ForemanShotKey.Nameplate => "nameplate",
            ForemanShotKey.ScaleWithCylinder => "scale_with_cylinder",
            _ => string.Empty,
        };

    public static bool IsDuringShot(ForemanShotKey shotKey)
        => shotKey is ForemanShotKey.Front
            or ForemanShotKey.Left
            or ForemanShotKey.Right
            or ForemanShotKey.Back;

    public static bool IsCroGasShot(ForemanShotKey shotKey)
        => shotKey is ForemanShotKey.Nameplate
            or ForemanShotKey.ScaleWithCylinder;

    public static bool TryParseDecision(string? value, out ForemanDecision decision)
    {
        decision = Normalize(value) switch
        {
            "approved" => ForemanDecision.Approved,
            "rejected" => ForemanDecision.Rejected,
            _ => default,
        };

        return Normalize(value) is "approved" or "rejected";
    }

    public static string ToWire(ForemanDecision decision)
        => decision switch
        {
            ForemanDecision.Approved => "approved",
            ForemanDecision.Rejected => "rejected",
            _ => string.Empty,
        };

    public static bool TryParseScopeIssueType(string? value, out ForemanScopeIssueType scopeType)
    {
        scopeType = Normalize(value) switch
        {
            "expand" => ForemanScopeIssueType.Expand,
            "reduce" => ForemanScopeIssueType.Reduce,
            _ => default,
        };

        return Normalize(value) is "expand" or "reduce";
    }

    public static string ToWire(ForemanScopeIssueType scopeType)
        => scopeType switch
        {
            ForemanScopeIssueType.Expand => "expand",
            ForemanScopeIssueType.Reduce => "reduce",
            _ => string.Empty,
        };

    public static bool TryParseCroGasMode(string? value, out ForemanCroGasMode mode)
    {
        mode = Normalize(value) switch
        {
            "measured" => ForemanCroGasMode.Measured,
            "deferred_to_coordinator" => ForemanCroGasMode.DeferredToCoordinator,
            _ => default,
        };

        return Normalize(value) is "measured" or "deferred_to_coordinator";
    }

    public static string ToWire(ForemanCroGasMode mode)
        => mode switch
        {
            ForemanCroGasMode.Measured => "measured",
            ForemanCroGasMode.DeferredToCoordinator => "deferred_to_coordinator",
            _ => string.Empty,
        };

    public static bool TryParseArchiveReason(string? value, out ForemanArchiveReason reason)
    {
        reason = Normalize(value) switch
        {
            "deleted" => ForemanArchiveReason.Deleted,
            "replaced" => ForemanArchiveReason.Replaced,
            _ => default,
        };

        return Normalize(value) is "deleted" or "replaced";
    }

    public static string ToWire(ForemanArchiveReason reason)
        => reason switch
        {
            ForemanArchiveReason.Deleted => "deleted",
            ForemanArchiveReason.Replaced => "replaced",
            _ => string.Empty,
        };

    public static bool TryParsePhotoTagKind(string? value, out ForemanPhotoTagKind tagKind)
    {
        tagKind = Normalize(value) switch
        {
            "preset" => ForemanPhotoTagKind.Preset,
            "custom" => ForemanPhotoTagKind.Custom,
            _ => default,
        };

        return Normalize(value) is "preset" or "custom";
    }

    public static string ToWire(ForemanPhotoTagKind tagKind)
        => tagKind switch
        {
            ForemanPhotoTagKind.Preset => "preset",
            ForemanPhotoTagKind.Custom => "custom",
            _ => string.Empty,
        };

    public static bool TryParseDuringPhotoKind(string? value, out ForemanDuringPhotoKind kind)
    {
        kind = Normalize(value) switch
        {
            "required" => ForemanDuringPhotoKind.Required,
            "extra" => ForemanDuringPhotoKind.Extra,
            _ => default,
        };

        return Normalize(value) is "required" or "extra";
    }

    public static string ToWire(ForemanDuringPhotoKind kind)
        => kind switch
        {
            ForemanDuringPhotoKind.Required => "required",
            ForemanDuringPhotoKind.Extra => "extra",
            _ => string.Empty,
        };

    public static bool TryParseMobileSyncMutationType(string? value, out ForemanMobileSyncMutationType mutationType)
    {
        mutationType = Normalize(value) switch
        {
            "photo" => ForemanMobileSyncMutationType.Photo,
            "workflow" => ForemanMobileSyncMutationType.Workflow,
            "issue" => ForemanMobileSyncMutationType.Issue,
            _ => default,
        };

        return Normalize(value) is "photo" or "workflow" or "issue";
    }

    public static string ToWire(ForemanMobileSyncMutationType mutationType)
        => mutationType switch
        {
            ForemanMobileSyncMutationType.Photo => "photo",
            ForemanMobileSyncMutationType.Workflow => "workflow",
            ForemanMobileSyncMutationType.Issue => "issue",
            _ => string.Empty,
        };

    public static bool TryParseMobileSyncWorkflowOperation(string? value, out ForemanMobileSyncWorkflowOperation operation)
    {
        operation = Normalize(value) switch
        {
            "during_object_upsert" => ForemanMobileSyncWorkflowOperation.DuringObjectUpsert,
            "cro_gas_upsert" => ForemanMobileSyncWorkflowOperation.CroGasUpsert,
            "cro_gas_clear" => ForemanMobileSyncWorkflowOperation.CroGasClear,
            "before_submitted" => ForemanMobileSyncWorkflowOperation.BeforeSubmitted,
            "during_completed" => ForemanMobileSyncWorkflowOperation.DuringCompleted,
            "after_submitted" => ForemanMobileSyncWorkflowOperation.AfterSubmitted,
            "issue_towar_reported" => ForemanMobileSyncWorkflowOperation.IssueTowarReported,
            "issue_scope_reported" => ForemanMobileSyncWorkflowOperation.IssueScopeReported,
            _ => default,
        };

        return Normalize(value) is
            "during_object_upsert"
            or "cro_gas_upsert"
            or "cro_gas_clear"
            or "before_submitted"
            or "during_completed"
            or "after_submitted"
            or "issue_towar_reported"
            or "issue_scope_reported";
    }

    public static string ToWire(ForemanMobileSyncWorkflowOperation operation)
        => operation switch
        {
            ForemanMobileSyncWorkflowOperation.DuringObjectUpsert => "during_object_upsert",
            ForemanMobileSyncWorkflowOperation.CroGasUpsert => "cro_gas_upsert",
            ForemanMobileSyncWorkflowOperation.CroGasClear => "cro_gas_clear",
            ForemanMobileSyncWorkflowOperation.BeforeSubmitted => "before_submitted",
            ForemanMobileSyncWorkflowOperation.DuringCompleted => "during_completed",
            ForemanMobileSyncWorkflowOperation.AfterSubmitted => "after_submitted",
            ForemanMobileSyncWorkflowOperation.IssueTowarReported => "issue_towar_reported",
            ForemanMobileSyncWorkflowOperation.IssueScopeReported => "issue_scope_reported",
            _ => string.Empty,
        };

    private static string? Normalize(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim().ToLowerInvariant();
}
