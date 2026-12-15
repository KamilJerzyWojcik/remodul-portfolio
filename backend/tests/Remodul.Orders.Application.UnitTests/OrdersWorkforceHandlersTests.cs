using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.Workforce;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class OrdersWorkforceHandlersTests
{
    private static readonly OrdersActorContext TestActor = new(Guid.NewGuid(), OrdersRole.Klient, Guid.NewGuid());

    [Fact]
    public async Task CreateWorker_handler_normalizes_inputs()
    {
        var commandPort = new FakeCommandPort();
        var sut = new CreateWorkerCommandHandler(commandPort);

        await sut.Handle(new CreateWorkerCommand(" Jan ", " Kowalski ", " 123 ", " jan@example.com ", TestActor), CancellationToken.None);

        Assert.Equal("CreateWorker", commandPort.LastCall);
        Assert.Equal("Jan", commandPort.LastFirstName);
        Assert.Equal("Kowalski", commandPort.LastLastName);
        Assert.Equal("123", commandPort.LastPhone);
        Assert.Equal("jan@example.com", commandPort.LastEmail);
        Assert.Equal(TestActor, commandPort.LastActor);
    }

    [Fact]
    public async Task CreateOrderWorker_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(new { id = Guid.NewGuid() });
        var commandPort = new FakeCommandPort { NextResult = expected };
        var sut = new CreateOrderWorkerCommandHandler(commandPort);
        var orderId = Guid.NewGuid();

        var result = await sut.Handle(
            new CreateOrderWorkerCommand(orderId, "Jan", "Kowalski", "123", "jan@example.com", TestActor),
            CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("CreateOrderWorker", commandPort.LastCall);
        Assert.Equal(orderId, commandPort.LastOrderId);
        Assert.Equal(TestActor, commandPort.LastActor);
    }

    private sealed class FakeQueryPort : IOrdersWorkforceQueryPort
    {
        public OrdersUseCaseResult NextResult { get; set; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }
        public OrdersActorContext? LastActor { get; private set; }

        public Task<OrdersUseCaseResult> ListWorkers(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
        {
            LastCall = "ListWorkers";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ListOwnWorkers(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
        {
            LastCall = "ListOwnWorkers";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ListOrderWorkers(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ListOrderWorkers";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }
    }

    private sealed class FakeCommandPort : IOrdersWorkforceCommandPort
    {
        public OrdersUseCaseResult NextResult { get; set; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }
        public Guid? LastOrderId { get; private set; }
        public OrdersActorContext? LastActor { get; private set; }
        public string? LastFirstName { get; private set; }
        public string? LastLastName { get; private set; }
        public string? LastPhone { get; private set; }
        public string? LastEmail { get; private set; }

        public Task<OrdersUseCaseResult> CreateWorker(string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CreateWorker";
            LastFirstName = firstName;
            LastLastName = lastName;
            LastPhone = phone;
            LastEmail = email;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UpdateWorker(Guid workerId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UpdateWorker";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> DeactivateWorker(Guid workerId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DeactivateWorker";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ResetWorkerPassword(Guid workerId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ResetWorkerPassword";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> CreateOwnWorker(string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CreateOwnWorker";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UpdateOwnWorker(Guid workerId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UpdateOwnWorker";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> DeactivateOwnWorker(Guid workerId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DeactivateOwnWorker";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ResetOwnWorkerPassword(Guid workerId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ResetOwnWorkerPassword";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> CreateOrderWorker(Guid orderId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CreateOrderWorker";
            LastOrderId = orderId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }
    }
}
