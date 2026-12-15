using System.Collections.Concurrent;

namespace Remodul.Iam.Api;

public interface ILoginAttemptGuard
{
    LoginAttemptDecision Evaluate(string login);
    void RegisterFailure(string login);
    void RegisterSuccess(string login);
}

public sealed record LoginAttemptDecision(bool IsLocked, TimeSpan? RetryAfter);

public sealed class InMemoryLoginAttemptGuard(TimeProvider timeProvider) : ILoginAttemptGuard
{
    private const int LockoutThreshold = 30;
    private static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(5);

    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly ConcurrentDictionary<string, LoginAttemptState> _attempts = new(StringComparer.OrdinalIgnoreCase);

    public LoginAttemptDecision Evaluate(string login)
    {
        var key = Normalize(login);
        if (key.Length == 0)
        {
            return new LoginAttemptDecision(false, null);
        }

        var now = _timeProvider.GetUtcNow();
        if (!_attempts.TryGetValue(key, out var state))
        {
            return new LoginAttemptDecision(false, null);
        }

        lock (state.SyncRoot)
        {
            if (state.LockedUntil is null || state.LockedUntil <= now)
            {
                state.LockedUntil = null;
                if (state.LockedUntil is null && state.FailedAttempts >= LockoutThreshold)
                {
                    state.FailedAttempts = 0;
                }

                return new LoginAttemptDecision(false, null);
            }

            return new LoginAttemptDecision(true, state.LockedUntil.Value - now);
        }
    }

    public void RegisterFailure(string login)
    {
        var key = Normalize(login);
        if (key.Length == 0)
        {
            return;
        }

        var state = _attempts.GetOrAdd(key, static _ => new LoginAttemptState());
        var now = _timeProvider.GetUtcNow();

        lock (state.SyncRoot)
        {
            if (state.LockedUntil is not null && state.LockedUntil > now)
            {
                return;
            }

            if (state.LockedUntil is not null && state.LockedUntil <= now)
            {
                state.LockedUntil = null;
                state.FailedAttempts = 0;
            }

            state.FailedAttempts++;
            if (state.FailedAttempts >= LockoutThreshold)
            {
                state.FailedAttempts = 0;
                state.LockedUntil = now.Add(LockoutDuration);
            }
        }
    }

    public void RegisterSuccess(string login)
    {
        var key = Normalize(login);
        if (key.Length == 0)
        {
            return;
        }

        _attempts.TryRemove(key, out _);
    }

    private static string Normalize(string? login) => string.IsNullOrWhiteSpace(login) ? string.Empty : login.Trim();

    private sealed class LoginAttemptState
    {
        public object SyncRoot { get; } = new();
        public int FailedAttempts { get; set; }
        public DateTimeOffset? LockedUntil { get; set; }
    }
}
