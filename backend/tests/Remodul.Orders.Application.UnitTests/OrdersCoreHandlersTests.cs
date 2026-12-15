using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class OrdersCoreHandlersTests
{
    private static readonly OrdersActorContext TestActor =
        new(Guid.NewGuid(), OrdersRole.Specjalista, Guid.NewGuid());

    [Fact]
    public async Task CreateOrder_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(new { status = "ok" });
        var commandRepo = new FakeOrderWritePort { NextResult = expected };
        var sut = new CreateOrderCommandHandler(commandRepo);

        var result = await sut.Handle(
            new CreateOrderCommand("Demontaz", Guid.NewGuid(), Guid.NewGuid(), "loc", "sap", "2026-03-01", null, null, TestActor),
            CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("CreateOrder", commandRepo.LastCall);
    }

    [Fact]
    public async Task CreateOrder_handler_normalizes_text_inputs()
    {
        var commandRepo = new FakeOrderWritePort();
        var sut = new CreateOrderCommandHandler(commandRepo);
        var executorCompanyId = Guid.NewGuid();
        var partnerId = Guid.NewGuid();

        await sut.Handle(
            new CreateOrderCommand(
                " Demontaz ",
                executorCompanyId,
                partnerId,
                " Lokalizacja ",
                " SAP-123 ",
                " 2026-03-01 ",
                true,
                "   ",
                TestActor),
            CancellationToken.None);

        Assert.Equal("Demontaz", commandRepo.LastCreateOrderType);
        Assert.Equal(executorCompanyId, commandRepo.LastCreateExecutorCompanyId);
        Assert.Equal(partnerId, commandRepo.LastCreatePartnerId);
        Assert.Equal("Lokalizacja", commandRepo.LastCreateLocation);
        Assert.Equal("SAP-123", commandRepo.LastCreateSapNumber);
        Assert.Equal("2026-03-01", commandRepo.LastCreateExecutionDate);
        Assert.Equal(true, commandRepo.LastCreateExceptionMode);
        Assert.Null(commandRepo.LastCreateExceptionJustification);
    }

    [Fact]
    public async Task UpdateOrderStageData_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Validation(new { code = "BAD_REQUEST" });
        var commandRepo = new FakeOrderWritePort { NextResult = expected };
        var sut = new UpdateOrderStageDataCommandHandler(commandRepo);

        var result = await sut.Handle(
            new UpdateOrderStageDataCommand(Guid.NewGuid(), "ZbieranieInformacji", new JsonObject(), TestActor),
            CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("UpdateStageData", commandRepo.LastCall);
    }

    [Fact]
    public async Task Transition_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Conflict(new { code = "CONFLICT" });
        var commandRepo = new FakeOrderTransitionPort { NextResult = expected };
        var sut = new TransitionOrderStatusCommandHandler(commandRepo);

        var result = await sut.Handle(new TransitionOrderStatusCommand(Guid.NewGuid(), OrderTransitionAction.StartExecution, TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("TransitionOrderStatus", commandRepo.LastCall);
    }

    [Fact]
    public async Task Transition_handler_passes_typed_action()
    {
        var commandRepo = new FakeOrderTransitionPort();
        var sut = new TransitionOrderStatusCommandHandler(commandRepo);

        await sut.Handle(new TransitionOrderStatusCommand(Guid.NewGuid(), OrderTransitionAction.StartExecution, TestActor), CancellationToken.None);

        Assert.Equal(OrderTransitionAction.StartExecution, commandRepo.LastTransitionAction);
    }

    [Fact]
    public async Task DecideException_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Forbidden(new { code = "FORBIDDEN" });
        var commandRepo = new FakeOrderExceptionDecisionPort { NextResult = expected };
        var sut = new DecideOrderExceptionCommandHandler(commandRepo);

        var result = await sut.Handle(
            new DecideOrderExceptionCommand(Guid.NewGuid(), OrderExceptionDecision.Approved, null, TestActor),
            CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("DecideException", commandRepo.LastCall);
    }

    [Fact]
    public async Task DecideException_handler_passes_typed_decision_and_normalized_reason()
    {
        var commandRepo = new FakeOrderExceptionDecisionPort();
        var sut = new DecideOrderExceptionCommandHandler(commandRepo);

        await sut.Handle(
            new DecideOrderExceptionCommand(Guid.NewGuid(), OrderExceptionDecision.Approved, "  bo tak  ", TestActor),
            CancellationToken.None);

        Assert.Equal(OrderExceptionDecision.Approved, commandRepo.LastDecision);
        Assert.Equal("bo tak", commandRepo.LastDecisionReason);
    }

    [Fact]
    public async Task Assign_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.TenantScopeViolation(new { code = "TENANT_SCOPE_VIOLATION" });
        var commandRepo = new FakeCommandStore { NextResult = expected };
        var sut = new AssignSubcontractorCommandHandler(commandRepo);

        var result = await sut.Handle(new AssignSubcontractorCommand(Guid.NewGuid(), Guid.NewGuid(), TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("AssignSubcontractor", commandRepo.LastCall);
    }

    [Fact]
    public async Task Revoke_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.NotFound(new { code = "NOT_FOUND" });
        var commandRepo = new FakeCommandStore { NextResult = expected };
        var sut = new RevokeSubcontractorAssignmentCommandHandler(commandRepo);

        var result = await sut.Handle(new RevokeSubcontractorAssignmentCommand(Guid.NewGuid(), TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("RevokeSubcontractorAssignment", commandRepo.LastCall);
    }

    [Fact]
    public async Task CompleteCrew_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(new { ok = true });
        var commandRepo = new FakeCommandStore { NextResult = expected };
        var sut = new CompleteCrewBySubcontractorCommandHandler(commandRepo);

        var result = await sut.Handle(
            new CompleteCrewBySubcontractorCommand(Guid.NewGuid(), Guid.NewGuid(), [Guid.NewGuid()], TestActor),
            CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("CompleteCrewBySubcontractor", commandRepo.LastCall);
    }

    [Fact]
    public async Task GetOrderHistory_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(Array.Empty<object>());
        var queryRepo = new FakeOrderHistoryReadPort { NextResult = expected };
        var sut = new GetOrderHistoryQueryHandler(queryRepo);

        var result = await sut.Handle(new GetOrderHistoryQuery(Guid.NewGuid(), TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("GetOrderHistory", queryRepo.LastCall);
    }

    [Fact]
    public async Task GetOrder_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(new { id = Guid.NewGuid() });
        var queryRepo = new FakeOrderDetailsReadPort { NextResult = expected };
        var sut = new GetOrderQueryHandler(queryRepo);

        var result = await sut.Handle(new GetOrderQuery(Guid.NewGuid(), TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("GetOrder", queryRepo.LastCall);
    }

    [Fact]
    public async Task ListOrders_handler_returns_repository_result()
    {
        var expected = new OrdersUseCaseResult.Success(Array.Empty<object>());
        var queryRepo = new FakeOrdersListReadPort { NextResult = expected };
        var sut = new ListOrdersQueryHandler(queryRepo);

        var result = await sut.Handle(new ListOrdersQuery("Gotowe72h", true, TestActor), CancellationToken.None);

        Assert.Same(expected, result);
        Assert.Equal("ListOrders", queryRepo.LastCall);
    }

    [Fact]
    public void Warehouse_requested_objects_normalizer_defaults_quantities_and_merges_duplicates()
    {
        var result = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeRequestedObjects(
            new[]
            {
                new OrderWarehouseRequestedObjectInput(" Regały suche ", null, null),
                new OrderWarehouseRequestedObjectInput("Regały suche", 2, null),
                new OrderWarehouseRequestedObjectInput("Kawomat", 1, null),
            });

        Assert.Empty(result.Errors);
        Assert.Equal(
            new[]
            {
                new OrderWarehouseRequestedObject("Regały suche", 3, TransportToWarehouse: true),
                new OrderWarehouseRequestedObject("Kawomat", 1, TransportToWarehouse: true),
            },
            result.Items);
    }

    [Fact]
    public void Warehouse_requested_objects_normalizer_preserves_explicit_transport_flag_per_item()
    {
        var result = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeRequestedObjects(
            new[]
            {
                new OrderWarehouseRequestedObjectInput("Klimatyzacja", 2, TransportToWarehouse: true),
                new OrderWarehouseRequestedObjectInput("Regały suche", 3, TransportToWarehouse: false),
            });

        Assert.Empty(result.Errors);
        Assert.Equal(
            new[]
            {
                new OrderWarehouseRequestedObject("Klimatyzacja", 2, TransportToWarehouse: true),
                new OrderWarehouseRequestedObject("Regały suche", 3, TransportToWarehouse: false),
            },
            result.Items);
    }

    [Fact]
    public void Warehouse_requested_objects_normalizer_duplicate_merge_keeps_first_transport_flag()
    {
        var result = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeRequestedObjects(
            new[]
            {
                new OrderWarehouseRequestedObjectInput("Klimatyzacja", 1, TransportToWarehouse: false),
                new OrderWarehouseRequestedObjectInput("Klimatyzacja", 2, TransportToWarehouse: true),
            });

        Assert.Empty(result.Errors);
        var item = Assert.Single(result.Items);
        Assert.Equal("Klimatyzacja", item.Name);
        Assert.Equal(3, item.Quantity);
        Assert.False(item.TransportToWarehouse);
    }

    [Fact]
    public void Warehouse_delivery_objects_normalizer_expands_new_quantity_to_physical_objects()
    {
        var result = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeDeliveryObjects(
            new[]
            {
                new OrderWarehouseDeliveryObjectInput(null, "Regały suche", 3),
            });

        Assert.Empty(result.Errors);
        Assert.Equal(
            new[] { "Regały suche 1/3", "Regały suche 2/3", "Regały suche 3/3" },
            result.Items.Select(item => item.Name));
        Assert.All(result.Items, item => Assert.Null(item.ObjectId));
    }

    [Fact]
    public void Warehouse_delivery_objects_normalizer_merges_duplicate_new_names_by_quantity_sum()
    {
        var result = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeDeliveryObjects(
            new[]
            {
                new OrderWarehouseDeliveryObjectInput(null, "Regały suche", 2),
                new OrderWarehouseDeliveryObjectInput(null, " Regały suche ", 3),
            });

        Assert.Empty(result.Errors);
        Assert.Equal(5, result.Items.Count);
        Assert.Equal("Regały suche 5/5", result.Items[^1].Name);
        Assert.Empty(result.DisposalItems);
    }

    [Fact]
    public void Warehouse_delivery_objects_normalizer_separates_warehouse_and_disposal_by_transport_flag()
    {
        var result = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeDeliveryObjects(
            new[]
            {
                new OrderWarehouseDeliveryObjectInput(null, "Klimatyzacja", 2, TransportToWarehouse: true),
                new OrderWarehouseDeliveryObjectInput(null, "Regały suche", 3, TransportToWarehouse: false),
                new OrderWarehouseDeliveryObjectInput(null, "Lada", null, TransportToWarehouse: null),
            });

        Assert.Empty(result.Errors);
        Assert.Equal(
            new[] { "Klimatyzacja 1/2", "Klimatyzacja 2/2", "Lada" },
            result.Items.Select(item => item.Name));
        Assert.All(result.Items, item => Assert.True(item.TransportToWarehouse));

        var disposal = Assert.Single(result.DisposalItems);
        Assert.Equal("Regały suche", disposal.Name);
        Assert.Equal(3, disposal.Quantity);
    }

    [Fact]
    public void Warehouse_delivery_objects_normalizer_disposal_items_skip_expansion_and_keep_bulk_quantity()
    {
        var result = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeDeliveryObjects(
            new[]
            {
                new OrderWarehouseDeliveryObjectInput(null, "Regały biale", 5, TransportToWarehouse: false),
            });

        Assert.Empty(result.Errors);
        Assert.Empty(result.Items);
        var disposal = Assert.Single(result.DisposalItems);
        Assert.Equal("Regały biale", disposal.Name);
        Assert.Equal(5, disposal.Quantity);
    }

    [Fact]
    public void Warehouse_delivery_objects_normalizer_rejects_quantity_above_one_for_existing_object()
    {
        var result = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeDeliveryObjects(
            new[]
            {
                new OrderWarehouseDeliveryObjectInput(Guid.NewGuid(), "Lada", 2),
            });

        Assert.Contains(result.Errors, error => error.Field == "objects.0.quantity");
    }

    [Fact]
    public async Task ReplaceWarehouseDeliveryObjects_handler_passes_expanded_quantity_to_repository()
    {
        var commandRepo = new FakeOrderWritePort();
        var sut = new ReplaceWarehouseDeliveryObjectsCommandHandler(commandRepo);
        var orderId = Guid.NewGuid();

        var result = await sut.Handle(
            new ReplaceWarehouseDeliveryObjectsCommand(
                orderId,
                new[]
                {
                    new OrderWarehouseDeliveryObjectInput(null, "Regały suche", 2),
                },
                TestActor),
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Success>(result);
        Assert.Equal("ReplaceWarehouseDeliveryObjects", commandRepo.LastCall);
        Assert.Equal(new[] { "Regały suche 1/2", "Regały suche 2/2" }, commandRepo.LastWarehouseItems.Select(item => item.Name));
    }

    [Fact]
    public async Task ReplaceWarehouseDeliveryObjects_handler_returns_validation_for_invalid_quantity()
    {
        var commandRepo = new FakeOrderWritePort();
        var sut = new ReplaceWarehouseDeliveryObjectsCommandHandler(commandRepo);

        var result = await sut.Handle(
            new ReplaceWarehouseDeliveryObjectsCommand(
                Guid.NewGuid(),
                new[]
                {
                    new OrderWarehouseDeliveryObjectInput(null, "Regały suche", 0),
                },
                TestActor),
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Validation>(result);
        Assert.Null(commandRepo.LastCall);
    }

    private sealed class FakeOrderWritePort : IOrderWritePort
    {
        public OrdersUseCaseResult NextResult { get; init; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }
        public string? LastCreateOrderType { get; private set; }
        public Guid LastCreateExecutorCompanyId { get; private set; }
        public Guid LastCreatePartnerId { get; private set; }
        public string? LastCreateLocation { get; private set; }
        public string? LastCreateSapNumber { get; private set; }
        public string? LastCreateExecutionDate { get; private set; }
        public bool? LastCreateExceptionMode { get; private set; }
        public string? LastCreateExceptionJustification { get; private set; }
        public IReadOnlyList<OrderWarehouseDeliveryObjectInput> LastWarehouseItems { get; private set; } = [];
        public IReadOnlyList<OrderDisposalObject> LastDisposalItems { get; private set; } = [];
        public Task<OrdersUseCaseResult> CreateOrder(string orderType, Guid executorCompanyId, Guid partnerId, string location, string sapNumber, string executionDate, bool? exceptionMode, string? exceptionJustification, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CreateOrder";
            LastCreateOrderType = orderType;
            LastCreateExecutorCompanyId = executorCompanyId;
            LastCreatePartnerId = partnerId;
            LastCreateLocation = location;
            LastCreateSapNumber = sapNumber;
            LastCreateExecutionDate = executionDate;
            LastCreateExceptionMode = exceptionMode;
            LastCreateExceptionJustification = exceptionJustification;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UpdateStageData(Guid orderId, string stage, JsonObject payload, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UpdateStageData";
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ReplaceWarehouseDeliveryObjects(
            Guid orderId,
            IReadOnlyList<OrderWarehouseDeliveryObjectInput> items,
            IReadOnlyList<OrderDisposalObject> disposalItems,
            OrdersActorContext actor,
            CancellationToken ct)
        {
            LastCall = "ReplaceWarehouseDeliveryObjects";
            LastWarehouseItems = items;
            LastDisposalItems = disposalItems;
            return Task.FromResult(NextResult);
        }
    }

    private sealed class FakeOrderTransitionPort : IOrderTransitionPort
    {
        public OrdersUseCaseResult NextResult { get; init; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }
        public OrderTransitionAction? LastTransitionAction { get; private set; }

        public Task<OrdersUseCaseResult> TransitionOrderStatus(Guid orderId, OrderTransitionAction transitionAction, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "TransitionOrderStatus";
            LastTransitionAction = transitionAction;
            return Task.FromResult(NextResult);
        }
    }

    private sealed class FakeOrderExceptionDecisionPort : IOrderExceptionDecisionPort
    {
        public OrdersUseCaseResult NextResult { get; init; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }
        public OrderExceptionDecision? LastDecision { get; private set; }
        public string? LastDecisionReason { get; private set; }

        public Task<OrdersUseCaseResult> DecideException(Guid orderId, OrderExceptionDecision decision, string? reason, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DecideException";
            LastDecision = decision;
            LastDecisionReason = reason;
            return Task.FromResult(NextResult);
        }
    }

    private sealed class FakeOrdersListReadPort : IOrdersListReadPort
    {
        public OrdersUseCaseResult NextResult { get; init; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }

        public Task<OrdersUseCaseResult> ListOrders(OrdersActorContext actor, string? status, bool? requiresAction, CancellationToken ct)
        {
            LastCall = "ListOrders";
            return Task.FromResult(NextResult);
        }
    }

    private sealed class FakeOrderDetailsReadPort : IOrderDetailsReadPort
    {
        public OrdersUseCaseResult NextResult { get; init; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }

        public Task<OrdersUseCaseResult> GetOrder(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "GetOrder";
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> GetWarehousemanObjectDetail(Guid orderId, Guid objectId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "GetWarehousemanObjectDetail";
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> GetPartnerView(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "GetPartnerView";
            return Task.FromResult(NextResult);
        }
    }

    private sealed class FakeOrderHistoryReadPort : IOrderHistoryReadPort
    {
        public OrdersUseCaseResult NextResult { get; init; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }

        public Task<OrdersUseCaseResult> GetOrderHistory(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "GetOrderHistory";
            return Task.FromResult(NextResult);
        }
    }

    private sealed class FakeCommandStore : IOrderCommandStore
    {
        public OrdersUseCaseResult NextResult { get; init; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }

        public Task<OrdersUseCaseResult> AssignSubcontractor(Guid orderId, Guid subcontractorId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "AssignSubcontractor";
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> RevokeSubcontractorAssignment(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "RevokeSubcontractorAssignment";
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> CompleteCrewBySubcontractor(Guid orderId, Guid foremanWorkerId, IReadOnlyList<Guid>? workerIds, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "CompleteCrewBySubcontractor";
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> CreateOrder(string orderType, Guid executorCompanyId, Guid partnerId, string location, string sapNumber, string executionDate, bool? exceptionMode, string? exceptionJustification, OrdersActorContext actor, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<OrdersUseCaseResult> UpdateStageData(Guid orderId, string stage, JsonObject payload, OrdersActorContext actor, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<OrdersUseCaseResult> ReplaceWarehouseDeliveryObjects(
            Guid orderId,
            IReadOnlyList<OrderWarehouseDeliveryObjectInput> items,
            IReadOnlyList<OrderDisposalObject> disposalItems,
            OrdersActorContext actor,
            CancellationToken ct)
            => throw new NotSupportedException();

        public Task<OrdersUseCaseResult> TransitionOrderStatus(Guid orderId, OrderTransitionAction transitionAction, OrdersActorContext actor, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<OrdersUseCaseResult> DecideException(Guid orderId, OrderExceptionDecision decision, string? reason, OrdersActorContext actor, CancellationToken ct)
            => throw new NotSupportedException();
    }
}
