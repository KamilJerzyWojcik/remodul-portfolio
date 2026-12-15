using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Actors;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class OrdersActorsHandlersTests
{
    private static readonly OrdersActorContext TestActor = new(Guid.NewGuid(), OrdersRole.Klient, Guid.NewGuid());

    [Fact]
    public async Task ListPartners_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(Array.Empty<object>());
        var queryPort = new FakeQueryPort { NextResult = expected };
        var sut = new ListPartnersQueryHandler(queryPort);

        var result = await sut.Handle(new ListPartnersQuery(true, TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("ListPartners", queryPort.LastCall);
        Assert.Equal(TestActor, queryPort.LastActor);
    }

    [Fact]
    public async Task CreatePartner_handler_normalizes_inputs()
    {
        var commandPort = new FakeCommandPort();
        var sut = new CreatePartnerCommandHandler(commandPort);

        await sut.Handle(
            new CreatePartnerCommand(" Jan ", " Kowalski ", " 123 ", " TEST@EXAMPLE.COM ", " pass ", TestActor),
            CancellationToken.None);

        Assert.Equal("CreatePartner", commandPort.LastCall);
        Assert.Equal("Jan", commandPort.LastFirstName);
        Assert.Equal("Kowalski", commandPort.LastLastName);
        Assert.Equal("123", commandPort.LastPhone);
        Assert.Equal("TEST@EXAMPLE.COM", commandPort.LastEmail);
        Assert.Equal("pass", commandPort.LastPassword);
        Assert.Equal(TestActor, commandPort.LastActor);
    }

    [Fact]
    public async Task ResetCoordinatorPassword_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(new { generatedPassword = "x" });
        var commandPort = new FakeCommandPort { NextResult = expected };
        var sut = new ResetCoordinatorPasswordCommandHandler(commandPort);
        var accountId = Guid.NewGuid();

        var result = await sut.Handle(new ResetCoordinatorPasswordCommand(accountId, TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("ResetCoordinatorPassword", commandPort.LastCall);
        Assert.Equal(accountId, commandPort.LastEntityId);
        Assert.Equal(TestActor, commandPort.LastActor);
    }

    private sealed class FakeQueryPort : IOrdersActorsQueryPort
    {
        public OrdersUseCaseResult NextResult { get; set; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }
        public OrdersActorContext? LastActor { get; private set; }

        public Task<OrdersUseCaseResult> ListExecutorCompanies(OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ListExecutorCompanies";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ListPartners(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
        {
            LastCall = "ListPartners";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ListWarehousemen(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
        {
            LastCall = "ListWarehousemen";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ListSpecialists(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
        {
            LastCall = "ListSpecialists";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ListCoordinators(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
        {
            LastCall = "ListCoordinators";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ListSubcontractors(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
        {
            LastCall = "ListSubcontractors";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }
    }

    private sealed class FakeCommandPort : IOrdersActorsCommandPort
    {
        public OrdersUseCaseResult NextResult { get; set; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }
        public Guid? LastEntityId { get; private set; }
        public OrdersActorContext? LastActor { get; private set; }
        public string? LastFirstName { get; private set; }
        public string? LastLastName { get; private set; }
        public string? LastPhone { get; private set; }
        public string? LastEmail { get; private set; }
        public string? LastPassword { get; private set; }

        public Task<OrdersUseCaseResult> CreatePartner(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CreatePartner";
            LastActor = actor;
            LastFirstName = firstName;
            LastLastName = lastName;
            LastPhone = phone;
            LastEmail = email;
            LastPassword = password;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UpdatePartner(Guid partnerId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UpdatePartner";
            LastEntityId = partnerId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> DeactivatePartner(Guid partnerId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DeactivatePartner";
            LastEntityId = partnerId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ResetPartnerPassword(Guid partnerId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ResetPartnerPassword";
            LastEntityId = partnerId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> CreateWarehouseman(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CreateWarehouseman";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UpdateWarehouseman(Guid warehousemanId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UpdateWarehouseman";
            LastEntityId = warehousemanId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> DeactivateWarehouseman(Guid warehousemanId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DeactivateWarehouseman";
            LastEntityId = warehousemanId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ResetWarehousemanPassword(Guid warehousemanId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ResetWarehousemanPassword";
            LastEntityId = warehousemanId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> CreateSpecialist(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CreateSpecialist";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UpdateSpecialist(Guid accountId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UpdateSpecialist";
            LastEntityId = accountId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ResetSpecialistPassword(Guid accountId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ResetSpecialistPassword";
            LastEntityId = accountId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> DeactivateSpecialist(Guid accountId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DeactivateSpecialist";
            LastEntityId = accountId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> CreateCoordinator(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CreateCoordinator";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UpdateCoordinator(Guid accountId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UpdateCoordinator";
            LastEntityId = accountId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ResetCoordinatorPassword(Guid accountId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ResetCoordinatorPassword";
            LastEntityId = accountId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> DeactivateCoordinator(Guid accountId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DeactivateCoordinator";
            LastEntityId = accountId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> CreateSubcontractor(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CreateSubcontractor";
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UpdateSubcontractor(Guid subcontractorId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UpdateSubcontractor";
            LastEntityId = subcontractorId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ResetSubcontractorPassword(Guid subcontractorId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ResetSubcontractorPassword";
            LastEntityId = subcontractorId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> DeactivateSubcontractor(Guid subcontractorId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DeactivateSubcontractor";
            LastEntityId = subcontractorId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }
    }
}
