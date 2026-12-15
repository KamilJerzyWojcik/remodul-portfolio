using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class ForemanWorkflowVocabularyTests
{
    [Fact]
    public void Foreman_workflow_vocabulary_is_domain_only()
    {
        Assert.Equal(
            [ForemanMediaContext.Before, ForemanMediaContext.During, ForemanMediaContext.DuringCro, ForemanMediaContext.After, ForemanMediaContext.IssueTowar, ForemanMediaContext.IssueScope],
            Enum.GetValues<ForemanMediaContext>());

        Assert.Equal(
            [ForemanShotKey.Front, ForemanShotKey.Left, ForemanShotKey.Right, ForemanShotKey.Back, ForemanShotKey.Nameplate, ForemanShotKey.ScaleWithCylinder],
            Enum.GetValues<ForemanShotKey>());

        Assert.Equal(
            [ForemanMobileSyncMutationType.Photo, ForemanMobileSyncMutationType.Workflow, ForemanMobileSyncMutationType.Issue],
            Enum.GetValues<ForemanMobileSyncMutationType>());
    }
}
