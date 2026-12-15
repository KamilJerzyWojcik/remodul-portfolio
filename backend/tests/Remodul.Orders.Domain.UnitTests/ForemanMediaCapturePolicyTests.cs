using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.UnitTests;

public sealed class ForemanMediaCapturePolicyTests
{
    [Fact]
    public void During_context_allows_only_during_shot_keys()
    {
        Assert.True(ForemanMediaCapturePolicy.IsShotKeyAllowed(ForemanMediaContext.During, ForemanShotKey.Front));
        Assert.True(ForemanMediaCapturePolicy.IsShotKeyAllowed(ForemanMediaContext.During, ForemanShotKey.Back));
        Assert.False(ForemanMediaCapturePolicy.IsShotKeyAllowed(ForemanMediaContext.During, ForemanShotKey.Nameplate));
    }

    [Fact]
    public void Cro_context_allows_only_cro_shot_keys()
    {
        Assert.True(ForemanMediaCapturePolicy.IsShotKeyAllowed(ForemanMediaContext.DuringCro, ForemanShotKey.ScaleWithCylinder));
        Assert.False(ForemanMediaCapturePolicy.IsShotKeyAllowed(ForemanMediaContext.DuringCro, ForemanShotKey.Left));
    }

    [Fact]
    public void Other_contexts_do_not_restrict_optional_shot_key()
    {
        Assert.True(ForemanMediaCapturePolicy.IsShotKeyAllowed(ForemanMediaContext.Before, ForemanShotKey.Nameplate));
        Assert.True(ForemanMediaCapturePolicy.IsShotKeyAllowed(ForemanMediaContext.IssueScope, ForemanShotKey.Back));
        Assert.True(ForemanMediaCapturePolicy.IsShotKeyAllowed(ForemanMediaContext.During, null));
    }
}
