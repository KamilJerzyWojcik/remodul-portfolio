namespace Remodul.Directories.Application.TestSupport;

public interface IDirectoriesTestSeedPort
{
    Task<DirectoriesTestSeedResult> Seed(
        DirectoriesTestSeedRequest request,
        CancellationToken cancellationToken);
}

public sealed record DirectoriesTestSeedRequest(
    IReadOnlyList<DirectoriesTestForemanSeed> Foremen,
    IReadOnlyList<DirectoriesTestForemanBookingSeed> ForemanBookings);

public sealed record DirectoriesTestForemanSeed(
    Guid ContractorAccountId,
    string ContractorRole,
    string FirstName,
    string LastName,
    string Phone,
    string? Reference);

public sealed record DirectoriesTestForemanBookingSeed(string ForemanReference, string Date);

public sealed record DirectoriesTestSeedResult(
    DirectoriesTestSeedFailure? Failure,
    IReadOnlyDictionary<string, Guid> ForemanIdsByReference);

public sealed record DirectoriesTestSeedFailure(string Code, string? Field = null, string? Message = null);
