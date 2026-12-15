using Remodul.Orders.Application.UseCases.WorkDocumentation;

namespace Remodul.Orders.Application.UnitTests;

public sealed class WorkDocumentationVocabularyTests
{
    [Theory]
    [InlineData(WorkDocumentationEventKind.GeneratedPdfUpdated, "GeneratedWorkDocumentationPdfUpdated")]
    [InlineData(WorkDocumentationEventKind.CoordinatorApproved, "WorkDocumentationApproved")]
    [InlineData(WorkDocumentationEventKind.ExecutionSealed, "WorkDocumentationSealed")]
    public void Event_kind_maps_to_current_wire_contract(WorkDocumentationEventKind kind, string expectedWire)
    {
        Assert.Equal(expectedWire, WorkDocumentationVocabulary.ToWire(kind));
        Assert.True(WorkDocumentationVocabulary.TryParseEventKind(expectedWire, out var parsed));
        Assert.Equal(kind, parsed);
    }

    [Theory]
    [InlineData(WorkDocumentationStorageFolder.GeneratedPdf, "generated-work-documentation")]
    [InlineData(WorkDocumentationStorageFolder.SealedPdf, "sealed-work-documentation")]
    public void Storage_folder_maps_to_current_path_segment(WorkDocumentationStorageFolder folder, string expectedPathSegment)
        => Assert.Equal(expectedPathSegment, WorkDocumentationVocabulary.ToStorageFolder(folder));

    [Theory]
    [InlineData(WorkDocumentationRealtimeChangeKind.GeneratedPdf, "work_documentation_pdf")]
    [InlineData(WorkDocumentationRealtimeChangeKind.SealedPdf, "sealed_work_documentation_pdf")]
    [InlineData(WorkDocumentationRealtimeChangeKind.CoordinatorApproval, "work_documentation_approval")]
    public void Realtime_change_kind_maps_to_current_wire_contract(
        WorkDocumentationRealtimeChangeKind kind,
        string expectedWire)
        => Assert.Equal(expectedWire, WorkDocumentationVocabulary.ToWire(kind));

    [Fact]
    public void Parsers_reject_unknown_or_blank_wire_values()
    {
        Assert.False(WorkDocumentationVocabulary.TryParseEventKind("unknown", out _));
    }
}
