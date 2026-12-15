using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.StageData;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class OrderStageDataPoliciesTests
{
    [Fact]
    public void Technical_data_is_complete_when_warehouse_transport_notes_are_empty_but_warehouseman_is_selected()
    {
        var snapshot = new OrderStageTechnicalDataSnapshot(
            ActivityDescription: "Likwidacja",
            KeysLocation: "Biuro ochrony",
            OldTechnologyPdf: "https://example.test/old.pdf",
            NewTechnologyPdf: "https://example.test/new.pdf",
            WorkGuidelines: "Demontaz bez prac glosnych po 16:00",
            CopperInstallationScope: "Pion A",
            CrewWorkLimitations: "Winda tylko do 15:00",
            WarehouseTransportRequired: true,
            WarehousemanId: Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"));

        Assert.True(OrderStageTechnicalDataCompletenessPolicy.IsComplete(snapshot));
    }

    [Fact]
    public void Technical_data_is_incomplete_when_required_warehouseman_is_missing()
    {
        var snapshot = new OrderStageTechnicalDataSnapshot(
            ActivityDescription: "Likwidacja",
            KeysLocation: "Biuro ochrony",
            OldTechnologyPdf: "https://example.test/old.pdf",
            NewTechnologyPdf: "https://example.test/new.pdf",
            WorkGuidelines: "Demontaz bez prac glosnych po 16:00",
            CopperInstallationScope: "Pion A",
            CrewWorkLimitations: "Winda tylko do 15:00",
            WarehouseTransportRequired: true,
            WarehousemanId: null);

        Assert.False(OrderStageTechnicalDataCompletenessPolicy.IsComplete(snapshot));
    }

    [Fact]
    public void Technical_data_is_complete_when_warehouse_transport_is_disabled()
    {
        var snapshot = new OrderStageTechnicalDataSnapshot(
            ActivityDescription: "Remodeling",
            KeysLocation: "Biuro ochrony",
            OldTechnologyPdf: "https://example.test/old.pdf",
            NewTechnologyPdf: "https://example.test/new.pdf",
            WorkGuidelines: "Demontaz bez prac glosnych po 16:00",
            CopperInstallationScope: "Pion A",
            CrewWorkLimitations: "Winda tylko do 15:00",
            WarehouseTransportRequired: false,
            WarehousemanId: null);

        Assert.True(OrderStageTechnicalDataCompletenessPolicy.IsComplete(snapshot));
    }

    [Fact]
    public void Technical_data_is_complete_without_items_to_take_after_redesign()
    {
        // Po redesignie (Slice 4) itemsToTake nie jest wymagane — utylizacja jest
        // wyrazana per-item flaga transportToWarehouse=false na liscie obiektow.
        var snapshot = new OrderStageTechnicalDataSnapshot(
            ActivityDescription: "Likwidacja",
            KeysLocation: "Biuro ochrony",
            OldTechnologyPdf: "https://example.test/old.pdf",
            NewTechnologyPdf: "https://example.test/new.pdf",
            WorkGuidelines: "Demontaz bez prac glosnych po 16:00",
            CopperInstallationScope: "Pion A",
            CrewWorkLimitations: "Winda tylko do 15:00",
            WarehouseTransportRequired: false,
            WarehousemanId: null);

        Assert.True(OrderStageTechnicalDataCompletenessPolicy.IsComplete(snapshot));
    }

    [Fact]
    public void Warehouseman_notification_is_created_only_for_new_effective_assignment()
    {
        var warehousemanId = Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
        var historyId = Guid.Parse("cccccccc-cccc-cccc-cccc-cccccccccccc");
        var orderId = Guid.Parse("dddddddd-dddd-dddd-dddd-dddddddddddd");

        var intent = OrderStageDataNotificationIntentPolicy.CreateWarehousemanAssignmentIntent(
            orderId,
            previousWarehouseTransportRequired: false,
            previousWarehousemanId: null,
            warehouseTransportRequired: true,
            warehousemanId,
            historyId);

        Assert.NotNull(intent);
        Assert.Equal(OrderStageDataNotificationKind.WarehousemanTaskAssigned, intent.Kind);
        Assert.Equal(orderId, intent.OrderId);
        Assert.Equal(warehousemanId, intent.TargetAccountId);
        Assert.Equal(historyId, intent.HistoryId);
    }

    [Fact]
    public async Task Technical_pdf_fields_reject_rooted_local_paths()
    {
        var payload = new JsonObject
        {
            ["oldTechnologyPdf"] = @"C:\outside\old.pdf",
            ["newTechnologyPdf"] = "https://example.test/new.pdf",
        };

        var useCase = new OrderStageDataUpdateUseCase(
            new FakeStageDataStore(),
            new FakeStageDataNotificationPort(),
            new FakeOrderDetailsReadPort());

        var result = await useCase.UpdateStageData(
            Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
            "ZbieranieInformacji",
            payload,
            new OrdersActorContext(
                Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
                OrdersRole.Specjalista,
                Guid.Parse("cccccccc-cccc-cccc-cccc-cccccccccccc")),
            CancellationToken.None);

        Assert.IsType<OrdersUseCaseResult.Validation>(result);
    }

    private sealed class FakeStageDataStore : IOrderStageDataCommandStore
    {
        private static readonly Guid OrderId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        private static readonly Guid ClientAccountId = Guid.Parse("dddddddd-dddd-dddd-dddd-dddddddddddd");
        private static readonly Guid ContractorAccountId = Guid.Parse("cccccccc-cccc-cccc-cccc-cccccccccccc");

        public Task<OrderStageDataOrder?> LoadOrder(Guid orderId, CancellationToken ct)
            => Task.FromResult<OrderStageDataOrder?>(new OrderStageDataOrder(
                OrderId,
                ClientAccountId,
                ContractorAccountId,
                PartnerId: ContractorAccountId,
                BusinessStatus: "Draft"));

        public Task<bool> IsOrderInActorScope(OrdersActorContext actor, Guid orderId, CancellationToken ct)
            => Task.FromResult(true);

        public Task<OrderStageDataHistoryEntry?> GetLatestHistoryEntry(Guid orderId, OrderStageDataHistoryEventKind eventKind, CancellationToken ct)
            => Task.FromResult<OrderStageDataHistoryEntry?>(null);

        public Task<OrderStageDataWarehousemanCandidate?> FindWarehouseman(Guid tenantAccountId, Guid warehousemanAccountId, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<bool> ClearWarehouseDeliveryObjects(Guid orderId, Guid contractorAccountId, CancellationToken ct)
            => throw new NotSupportedException();

        public Guid AppendHistory(Guid orderId, OrdersActorContext actor, OrderStageDataHistoryEventKind eventKind, object? payload = null)
            => throw new NotSupportedException();

        public Task<OrderStageDataSubcontractorAssignment?> FindSubcontractorAssignment(Guid orderId, Guid contractorAccountId, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<bool> ActiveSubcontractorExists(Guid contractorAccountId, Guid subcontractorId, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<IReadOnlyList<OrderStageDataWorkerCandidate>> FindActiveOwnWorkers(Guid contractorAccountId, IReadOnlyCollection<Guid> workerIds, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<Guid?> GetCurrentForemanWorkerId(Guid orderId, Guid contractorAccountId, CancellationToken ct)
            => throw new NotSupportedException();

        public Task UpsertWorkerMobileAssignment(Guid orderId, Guid contractorAccountId, Guid workerId, DateTimeOffset assignedAt, CancellationToken ct)
            => throw new NotSupportedException();

        public void UpdateOrderLocation(Guid orderId, string location)
            => throw new NotSupportedException();

        public void UpdateOrderBusinessStatus(Guid orderId, string businessStatus)
            => throw new NotSupportedException();

        public void UpdateOrderFormStage(Guid orderId, string formStage, DateTimeOffset updatedAt)
            => throw new NotSupportedException();

        public Task SaveChanges(CancellationToken ct)
            => throw new NotSupportedException();
    }

    private sealed class FakeStageDataNotificationPort : IOrderStageDataNotificationPort
    {
        public Task Notify(OrderStageDataNotificationIntent intent, CancellationToken ct)
            => throw new NotSupportedException();
    }

    private sealed class FakeOrderDetailsReadPort : IOrderDetailsReadPort
    {
        public Task<OrdersUseCaseResult> GetOrder(Guid orderId, OrdersActorContext actor, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<OrdersUseCaseResult> GetWarehousemanObjectDetail(Guid orderId, Guid objectId, OrdersActorContext actor, CancellationToken ct)
            => throw new NotSupportedException();

        public Task<OrdersUseCaseResult> GetPartnerView(Guid orderId, OrdersActorContext actor, CancellationToken ct)
            => throw new NotSupportedException();
    }
}
