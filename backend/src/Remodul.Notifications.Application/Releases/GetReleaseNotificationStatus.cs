using Remodul.Notifications.Application.Ports;

namespace Remodul.Notifications.Application.Releases;

public sealed class GetReleaseNotificationStatus(IReleasePublicationRepository releases)
{
    private readonly IReleasePublicationRepository _releases = releases;

    public Task<ReleaseDispatchState?> Handle(string releaseId, CancellationToken cancellationToken)
        => _releases.GetStatus(releaseId, cancellationToken);
}
