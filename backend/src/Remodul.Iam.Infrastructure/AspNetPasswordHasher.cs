using Microsoft.AspNetCore.Identity;
using Remodul.Iam.Application.Ports;

namespace Remodul.Iam.Infrastructure;

public sealed class AspNetPasswordHasher : IPasswordHasher
{
    private readonly PasswordHasher<object> _hasher = new();
    private readonly object _dummy = new();

    public string HashPassword(string password)
        => _hasher.HashPassword(_dummy, password);

    public bool VerifyHashedPassword(string passwordHash, string providedPassword)
        => _hasher.VerifyHashedPassword(_dummy, passwordHash, providedPassword) == PasswordVerificationResult.Success;
}

