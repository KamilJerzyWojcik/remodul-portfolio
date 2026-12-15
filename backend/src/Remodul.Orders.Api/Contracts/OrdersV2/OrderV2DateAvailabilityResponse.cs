namespace Remodul.Orders.Api.Contracts.OrdersV2;

public sealed record OrderV2DateAvailabilityReasonResponse(string Date, IReadOnlyList<string> Codes);

public sealed record OrderV2DateAvailabilityResponse(
    string CurrentDate,
    string? SuggestedDate,
    IReadOnlyList<string> DisabledDates,
    IReadOnlyList<OrderV2DateAvailabilityReasonResponse> Reasons);
