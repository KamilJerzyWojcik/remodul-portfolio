using System.Collections.Concurrent;
using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Application.WebPush;

namespace Remodul.Notifications.Infrastructure;

public sealed class InMemoryWebPushDeliveryClient : IWebPushDeliveryClient
{
    private ConcurrentQueue<InMemoryWebPushAttempt> _attempts = new();
    private ConcurrentDictionary<string, byte> _throwEndpoints = new(StringComparer.OrdinalIgnoreCase);
    private TaskCompletionSource<bool>? _blockedAttemptReached;
    private TaskCompletionSource<bool>? _blockedAttemptRelease;

    public IReadOnlyList<InMemoryWebPushAttempt> Attempts => _attempts.ToArray();

    public void Reset()
    {
        _attempts = new ConcurrentQueue<InMemoryWebPushAttempt>();
        _throwEndpoints = new ConcurrentDictionary<string, byte>(StringComparer.OrdinalIgnoreCase);
        _blockedAttemptReached = null;
        _blockedAttemptRelease = null;
    }

    public void ThrowForEndpoint(string endpoint)
    {
        _throwEndpoints[endpoint] = 0;
    }

    public void AllowEndpoint(string endpoint)
    {
        _throwEndpoints.TryRemove(endpoint, out _);
    }

    public void BlockNextAttempt()
    {
        _blockedAttemptReached = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        _blockedAttemptRelease = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
    }

    public Task WaitForBlockedAttemptAsync(CancellationToken cancellationToken = default)
        => _blockedAttemptReached?.Task.WaitAsync(cancellationToken) ?? Task.CompletedTask;

    public void ReleaseBlockedAttempts()
    {
        _blockedAttemptRelease?.TrySetResult(true);
    }

    public async Task<WebPushDeliveryResult> SendNotification(WebPushDeliveryRequest request, CancellationToken cancellationToken)
    {
        if (_blockedAttemptReached is not null && _blockedAttemptRelease is not null)
        {
            _blockedAttemptReached.TrySetResult(true);
            await _blockedAttemptRelease.Task.WaitAsync(cancellationToken);
            _blockedAttemptReached = null;
            _blockedAttemptRelease = null;
        }

        _attempts.Enqueue(new InMemoryWebPushAttempt(
            request.Endpoint,
            request.NotificationId,
            request.Url,
            request.Title,
            request.Body,
            request.Tag,
            request.Data));

        if (_throwEndpoints.ContainsKey(request.Endpoint))
        {
            throw new InvalidOperationException($"Simulated delivery failure for {request.Endpoint}");
        }

        if (request.Endpoint.Contains("/gone", StringComparison.OrdinalIgnoreCase))
        {
            return WebPushDeliveryResult.Failure(410);
        }

        if (request.Endpoint.Contains("/missing", StringComparison.OrdinalIgnoreCase))
        {
            return WebPushDeliveryResult.Failure(404);
        }

        return WebPushDeliveryResult.Success();
    }
}

public sealed record InMemoryWebPushAttempt(
    string Endpoint,
    string NotificationId,
    string Url,
    string Title,
    string Body,
    string Tag,
    IReadOnlyDictionary<string, string?> Data)
{
    public string ReleaseId => NotificationId;
}
