using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.ExecutorCompanies;
using Remodul.Orders.Application.UseCases.OrderDateAvailability;
using Remodul.Orders.Infrastructure.Time;

namespace Remodul.Api.UnitTests;

public sealed class GetOrderDateAvailabilityQueryHandlerTests
{
    [Fact]
    public async Task Handle_returns_validation_error_for_bad_from_date()
    {
        var handler = CreateHandler();

        var result = await handler.Handle(
            new GetOrderDateAvailabilityQuery(new OrdersV2ActorContext(Guid.NewGuid(), "Specjalista", Guid.NewGuid()), Guid.NewGuid(), "bad", "2026-03-01"),
            CancellationToken.None);

        Assert.False(result.IsForbidden);
        Assert.Single(result.ValidationErrors);
        Assert.Equal("from", result.ValidationErrors[0].Field);
    }

    [Fact]
    public async Task Handle_returns_tenant_scope_violation_when_partnership_missing()
    {
        var handler = CreateHandler(hasPartnership: false);

        var result = await handler.Handle(
            new GetOrderDateAvailabilityQuery(new OrdersV2ActorContext(Guid.NewGuid(), "Specjalista", Guid.NewGuid()), Guid.NewGuid(), "2026-02-20", "2026-02-21"),
            CancellationToken.None);

        Assert.True(result.IsTenantScopeViolation);
    }

    [Fact]
    public async Task Handle_returns_empty_payload_when_active_contract_missing()
    {
        var handler = CreateHandler(returnNoActiveContract: true);

        var result = await handler.Handle(
            new GetOrderDateAvailabilityQuery(new OrdersV2ActorContext(Guid.NewGuid(), "Specjalista", Guid.NewGuid()), Guid.NewGuid(), "2026-02-20", "2026-02-28"),
            CancellationToken.None);

        Assert.NotNull(result.Payload);
        Assert.Equal("2026-02-20", result.Payload.CurrentDate);
        Assert.Empty(result.Payload.DisabledDates);
        Assert.Empty(result.Payload.Reasons);
        Assert.Equal("2026-02-20", result.Payload.SuggestedDate);
    }

    [Fact]
    public async Task Handle_marks_days_before_contract_lead_time_as_disabled()
    {
        var handler = CreateHandler(
            now: new DateTimeOffset(2026, 2, 20, 0, 0, 0, TimeSpan.Zero),
            activeContractRules: new OrderDateAvailabilityContractRulesReadModel(10));

        var result = await handler.Handle(
            new GetOrderDateAvailabilityQuery(new OrdersV2ActorContext(Guid.NewGuid(), "Specjalista", Guid.NewGuid()), Guid.NewGuid(), "2026-02-20", "2026-02-28"),
            CancellationToken.None);

        Assert.NotNull(result.Payload);
        Assert.Equal("2026-02-20", result.Payload.CurrentDate);
        Assert.Contains("2026-02-28", result.Payload.DisabledDates);
        Assert.Null(result.Payload.SuggestedDate);
    }

    [Fact]
    public async Task Handle_uses_warsaw_local_date_for_current_date()
    {
        var utcBoundary = new DateTimeOffset(DateTime.UtcNow.Date.AddHours(23).AddMinutes(30), TimeSpan.Zero);
        var expectedCurrentDate = TimeZoneInfo.ConvertTime(
            utcBoundary,
            FindWarsawTimeZone()).Date.ToString("yyyy-MM-dd");
        var handler = CreateHandler(
            now: utcBoundary,
            activeContractRules: new OrderDateAvailabilityContractRulesReadModel(7));

        var result = await handler.Handle(
            new GetOrderDateAvailabilityQuery(new OrdersV2ActorContext(Guid.NewGuid(), "Specjalista", Guid.NewGuid()), Guid.NewGuid(), expectedCurrentDate, expectedCurrentDate),
            CancellationToken.None);

        Assert.NotNull(result.Payload);
        Assert.Equal(expectedCurrentDate, result.Payload.CurrentDate);
        Assert.Contains(expectedCurrentDate, result.Payload.DisabledDates);
    }

    private static GetOrderDateAvailabilityQueryHandler CreateHandler(
        bool hasPartnership = true,
        DateTimeOffset? now = null,
        OrderDateAvailabilityContractRulesReadModel? activeContractRules = null,
        bool returnNoActiveContract = false)
        => new(
            new FakeAccessRepository(
                hasPartnership,
                returnNoActiveContract ? null : activeContractRules ?? new OrderDateAvailabilityContractRulesReadModel(7)),
            new TestClock(new FakeTimeProvider(now ?? new DateTimeOffset(2026, 2, 20, 0, 0, 0, TimeSpan.Zero))));

    private sealed class FakeAccessRepository(bool hasPartnership, OrderDateAvailabilityContractRulesReadModel? activeContractRules) : IOrderDateAvailabilityAccessRepository
    {
        public Task<bool> HasActivePartnership(Guid clientTenantAccountId, Guid executorCompanyId, CancellationToken ct)
            => Task.FromResult(hasPartnership);

        public Task<OrderDateAvailabilityContractRulesReadModel?> GetActiveContractRules(Guid clientTenantAccountId, Guid executorCompanyId, CancellationToken ct)
            => Task.FromResult(activeContractRules);
    }

    private sealed class FakeTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private static TimeZoneInfo FindWarsawTimeZone()
    {
        foreach (var id in new[] { "Europe/Warsaw", "Central European Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        throw new InvalidOperationException("Warsaw time zone not found.");
    }
}
