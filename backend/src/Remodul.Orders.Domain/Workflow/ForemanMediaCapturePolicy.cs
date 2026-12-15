namespace Remodul.Orders.Domain.Workflow;

public static class ForemanMediaCapturePolicy
{
    public static bool IsShotKeyAllowed(ForemanMediaContext context, ForemanShotKey? shotKey)
    {
        if (!shotKey.HasValue)
            return true;

        return context switch
        {
            ForemanMediaContext.During => shotKey.Value is ForemanShotKey.Front or ForemanShotKey.Left or ForemanShotKey.Right or ForemanShotKey.Back,
            ForemanMediaContext.DuringCro => shotKey.Value is ForemanShotKey.Nameplate or ForemanShotKey.ScaleWithCylinder,
            _ => true,
        };
    }
}
