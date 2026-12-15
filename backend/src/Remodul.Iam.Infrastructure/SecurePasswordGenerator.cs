using System.Security.Cryptography;
using Remodul.Iam.Application.Ports;

namespace Remodul.Iam.Infrastructure;

public sealed class SecurePasswordGenerator : IPasswordGenerator
{
    private const int PasswordLength = 12;

    // Avoid ambiguous characters (0/O, 1/l/I) for easier human sharing.
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

    public string Generate()
    {
        var bytes = RandomNumberGenerator.GetBytes(PasswordLength);
        var chars = new char[PasswordLength];

        for (var i = 0; i < chars.Length; i++)
            chars[i] = Alphabet[bytes[i] % Alphabet.Length];

        return new string(chars);
    }
}

