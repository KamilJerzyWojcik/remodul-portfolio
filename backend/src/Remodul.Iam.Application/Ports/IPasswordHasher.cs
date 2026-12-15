namespace Remodul.Iam.Application.Ports;

public interface IPasswordHasher
{
    string HashPassword(string password);
    bool VerifyHashedPassword(string passwordHash, string providedPassword);
}

