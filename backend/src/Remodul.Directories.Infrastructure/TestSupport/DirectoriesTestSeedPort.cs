using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Remodul.Directories.Application.TestSupport;
using Remodul.Directories.Domain;

namespace Remodul.Directories.Infrastructure.TestSupport;

public sealed class DirectoriesTestSeedPort(DbContext dbContext) : IDirectoriesTestSeedPort
{
    public async Task<DirectoriesTestSeedResult> Seed(
        DirectoriesTestSeedRequest request,
        CancellationToken cancellationToken)
    {
        var foremanByReference = new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase);

        foreach (var foreman in request.Foremen)
        {
            if (!HasRole(foreman.ContractorRole, "Contractor"))
                return Failure("INVALID_CONTRACTOR_ROLE");

            Foreman foremanDomain;
            try
            {
                foremanDomain = new Foreman(
                    id: Guid.NewGuid(),
                    contractorAccountId: foreman.ContractorAccountId,
                    firstName: foreman.FirstName,
                    lastName: foreman.LastName,
                    phone: foreman.Phone);
            }
            catch
            {
                return Failure("INVALID_FOREMAN");
            }

            dbContext.Set<ForemanEntity>().Add(new ForemanEntity
            {
                Id = foremanDomain.Id,
                ContractorAccountId = foremanDomain.ContractorAccountId,
                FirstName = foremanDomain.FirstName,
                LastName = foremanDomain.LastName,
                Phone = foremanDomain.Phone,
            });

            if (!string.IsNullOrWhiteSpace(foreman.Reference))
                foremanByReference[foreman.Reference.Trim()] = foremanDomain.Id;
        }

        foreach (var booking in request.ForemanBookings)
        {
            if (string.IsNullOrWhiteSpace(booking.ForemanReference))
                return Failure("MISSING_FOREMAN_REFERENCE");

            if (!foremanByReference.TryGetValue(booking.ForemanReference.Trim(), out var foremanId))
                return Failure("UNKNOWN_FOREMAN_REFERENCE");

            if (!DateOnly.TryParseExact(booking.Date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedDate))
                return Failure("INVALID_DATE", field: "date", message: "Expected format: yyyy-MM-dd.");

            dbContext.Set<ForemanBookingEntity>().Add(new ForemanBookingEntity
            {
                Id = Guid.NewGuid(),
                ForemanId = foremanId,
                Date = parsedDate,
            });
        }

        if (request.Foremen.Count > 0 || request.ForemanBookings.Count > 0)
            await dbContext.SaveChangesAsync(cancellationToken);

        return new DirectoriesTestSeedResult(null, foremanByReference);
    }

    private static DirectoriesTestSeedResult Failure(
        string code,
        string? field = null,
        string? message = null)
        => new(
            new DirectoriesTestSeedFailure(code, field, message),
            new Dictionary<string, Guid>());

    private static bool HasRole(string role, string expected)
        => string.Equals(role, expected, StringComparison.Ordinal);
}
