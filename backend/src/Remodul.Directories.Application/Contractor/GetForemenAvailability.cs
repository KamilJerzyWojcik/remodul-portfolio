using Remodul.Directories.Application.Ports;

namespace Remodul.Directories.Application.Contractor;

public sealed record ForemanAvailabilityItem(Guid ForemanId, string FullName, bool Selectable);

public sealed class GetForemenAvailability(IForemanRepository foremen, IForemanBookingRepository bookings)
{
    private readonly IForemanRepository _foremen = foremen;
    private readonly IForemanBookingRepository _bookings = bookings;

    public async Task<IReadOnlyList<ForemanAvailabilityItem>> Handle(Guid contractorAccountId, DateOnly date, CancellationToken cancellationToken)
    {
        if (contractorAccountId == Guid.Empty) return [];

        var foremen = await _foremen.ListByContractorAccountId(contractorAccountId, cancellationToken);
        var bookedForemanIds = await _bookings.ListBookedForemanIds(contractorAccountId, date, cancellationToken);

        return foremen
            .Select(x => new ForemanAvailabilityItem(
                ForemanId: x.Id,
                FullName: x.FullName,
                Selectable: !bookedForemanIds.Contains(x.Id)))
            .OrderBy(x => x.FullName)
            .ToList();
    }
}

