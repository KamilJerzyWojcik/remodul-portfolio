using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Api.UnitTests;

public sealed class ForemanWorkflowVocabularyWireMapperTests
{
    [Fact]
    public void Media_contexts_parse_wire_values_and_limit_mobile_photo_contexts()
    {
        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(" before ", out var before));
        Assert.Equal(ForemanMediaContext.Before, before);

        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseMediaContext("during_cro", out var duringCro));
        Assert.Equal("during_cro", ForemanWorkflowVocabularyWireMapper.ToWire(duringCro));

        Assert.True(ForemanWorkflowVocabularyWireMapper.IsMobileSyncPhotoContext(ForemanMediaContext.After));
        Assert.False(ForemanWorkflowVocabularyWireMapper.IsMobileSyncPhotoContext(ForemanMediaContext.IssueScope));
        Assert.False(ForemanWorkflowVocabularyWireMapper.TryParseMediaContext("warehouse", out _));
    }

    [Fact]
    public void Shot_keys_are_partitioned_by_workflow_area()
    {
        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseShotKey(" BACK ", out var back));
        Assert.True(ForemanWorkflowVocabularyWireMapper.IsDuringShot(back));
        Assert.False(ForemanWorkflowVocabularyWireMapper.IsCroGasShot(back));

        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseShotKey("scale_with_cylinder", out var scale));
        Assert.True(ForemanWorkflowVocabularyWireMapper.IsCroGasShot(scale));
        Assert.False(ForemanWorkflowVocabularyWireMapper.IsDuringShot(scale));
        Assert.Equal("scale_with_cylinder", ForemanWorkflowVocabularyWireMapper.ToWire(scale));
    }

    [Fact]
    public void Decisions_scope_types_and_modes_parse_closed_sets()
    {
        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseDecision("approved", out var decision));
        Assert.Equal(ForemanDecision.Approved, decision);
        Assert.Equal("approved", ForemanWorkflowVocabularyWireMapper.ToWire(decision));
        Assert.False(ForemanWorkflowVocabularyWireMapper.TryParseDecision("maybe", out _));

        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseScopeIssueType("reduce", out var scopeType));
        Assert.Equal(ForemanScopeIssueType.Reduce, scopeType);
        Assert.Equal("reduce", ForemanWorkflowVocabularyWireMapper.ToWire(scopeType));

        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseCroGasMode("deferred_to_coordinator", out var mode));
        Assert.Equal(ForemanCroGasMode.DeferredToCoordinator, mode);
        Assert.Equal("deferred_to_coordinator", ForemanWorkflowVocabularyWireMapper.ToWire(mode));
    }

    [Fact]
    public void Media_tags_archive_reasons_and_mobile_sync_operations_parse_closed_sets()
    {
        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParsePhotoTagKind("custom", out var tagKind));
        Assert.Equal(ForemanPhotoTagKind.Custom, tagKind);
        Assert.Equal("custom", ForemanWorkflowVocabularyWireMapper.ToWire(tagKind));

        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseArchiveReason("replaced", out var archiveReason));
        Assert.Equal(ForemanArchiveReason.Replaced, archiveReason);
        Assert.Equal("replaced", ForemanWorkflowVocabularyWireMapper.ToWire(archiveReason));

        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseDuringPhotoKind("required", out var photoKind));
        Assert.Equal(ForemanDuringPhotoKind.Required, photoKind);
        Assert.Equal("required", ForemanWorkflowVocabularyWireMapper.ToWire(photoKind));

        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseMobileSyncMutationType("workflow", out var mutationType));
        Assert.Equal(ForemanMobileSyncMutationType.Workflow, mutationType);
        Assert.Equal("workflow", ForemanWorkflowVocabularyWireMapper.ToWire(mutationType));

        Assert.True(ForemanWorkflowVocabularyWireMapper.TryParseMobileSyncWorkflowOperation("issue_scope_reported", out var operation));
        Assert.Equal(ForemanMobileSyncWorkflowOperation.IssueScopeReported, operation);
        Assert.Equal("issue_scope_reported", ForemanWorkflowVocabularyWireMapper.ToWire(operation));
        Assert.False(ForemanWorkflowVocabularyWireMapper.TryParseMobileSyncWorkflowOperation("unknown", out _));
    }
}
