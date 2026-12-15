using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.PlanningAndNotifications;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class PlanningNotificationsHandlersTests
{
    private static readonly OrdersActorContext TestActor = new(Guid.NewGuid(), OrdersRole.Klient, Guid.NewGuid());

    [Fact]
    public async Task GetPlanningCalendar_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(Array.Empty<object>());
        var planningPort = new FakePlanningQueryPort { NextResult = expected };
        var sut = new GetPlanningCalendarQueryHandler(planningPort);

        var result = await sut.Handle(new GetPlanningCalendarQuery(" 2026-03-01 ", " 2026-03-31 ", TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("GetPlanningCalendar", planningPort.LastCall);
        Assert.Equal("2026-03-01", planningPort.LastFrom);
        Assert.Equal("2026-03-31", planningPort.LastTo);
    }

    [Fact]
    public async Task GetPlanningCalendarFuture_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(Array.Empty<object>());
        var planningPort = new FakePlanningQueryPort { NextResult = expected };
        var sut = new GetPlanningCalendarFutureQueryHandler(planningPort);

        var result = await sut.Handle(new GetPlanningCalendarFutureQuery(" 2026-03-01 ", 12, TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("GetPlanningCalendarFuture", planningPort.LastCall);
        Assert.Equal("2026-03-01", planningPort.LastFrom);
        Assert.Equal(12, planningPort.LastLimit);
    }

    [Fact]
    public async Task GetCoordinatorCroBoard_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(new { totalKg = "0" });
        var planningPort = new FakePlanningQueryPort { NextResult = expected };
        var sut = new GetCoordinatorCroBoardQueryHandler(planningPort);

        var result = await sut.Handle(new GetCoordinatorCroBoardQuery(" 2026-03-01 ", " 2026-03-31 ", TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("GetCoordinatorCroBoard", planningPort.LastCall);
        Assert.Equal("2026-03-01", planningPort.LastFrom);
        Assert.Equal("2026-03-31", planningPort.LastTo);
    }

    [Fact]
    public async Task GetOrderDateAvailability_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(new { suggestedDate = "2026-03-10" });
        var planningPort = new FakePlanningQueryPort { NextResult = expected };
        var sut = new GetOrderDateAvailabilityCommandHandler(planningPort);
        var executorCompanyId = Guid.NewGuid();

        var result = await sut.Handle(
            new GetOrderDateAvailabilityCommand(executorCompanyId, " 2026-03-01 ", " 2026-03-31 ", TestActor),
            CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("GetOrderDateAvailability", planningPort.LastCall);
        Assert.Equal(executorCompanyId, planningPort.LastExecutorCompanyId);
        Assert.Equal("2026-03-01", planningPort.LastFrom);
        Assert.Equal("2026-03-31", planningPort.LastTo);
    }

    private sealed class FakePlanningQueryPort : IOrdersPlanningQueryPort
    {
        public OrdersUseCaseResult NextResult { get; set; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }
        public Guid? LastExecutorCompanyId { get; private set; }
        public string? LastFrom { get; private set; }
        public string? LastTo { get; private set; }
        public int? LastLimit { get; private set; }

        public Task<OrdersUseCaseResult> GetOrderDateAvailability(Guid executorCompanyId, string from, string to, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "GetOrderDateAvailability";
            LastExecutorCompanyId = executorCompanyId;
            LastFrom = from;
            LastTo = to;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> GetPlanningCalendar(OrdersActorContext actor, string from, string to, CancellationToken ct)
        {
            LastCall = "GetPlanningCalendar";
            LastFrom = from;
            LastTo = to;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> GetCoordinatorBoard(OrdersActorContext actor, string from, int days, CancellationToken ct)
        {
            LastCall = "GetCoordinatorBoard";
            LastFrom = from;
            LastLimit = days;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> GetCoordinatorCroBoard(OrdersActorContext actor, string from, string to, CancellationToken ct)
        {
            LastCall = "GetCoordinatorCroBoard";
            LastFrom = from;
            LastTo = to;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> GetPlanningCalendarFuture(OrdersActorContext actor, string from, int? limit, CancellationToken ct)
        {
            LastCall = "GetPlanningCalendarFuture";
            LastFrom = from;
            LastLimit = limit;
            return Task.FromResult(NextResult);
        }
    }

}
