using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderWorkDocumentationSnapshotService(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort)
{
    private static readonly string[] RelevantEventTypes =
    [
        "OrderCreated",
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.MediaCompleted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.MediaArchived),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.MediaTagsUpdated),
        "CoordinatorDataCollectionUpdated",
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.BeforeSubmitted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.BeforePartnerDecided),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.DuringObjectUpserted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.DuringShotUpserted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.DuringCroGasSaved),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.DuringCompleted),
        "CoordinatorCroGasConfirmed",
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.AfterSubmitted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.AfterPartnerDecided),
    ];
    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;

    public async Task<OrderWorkDocumentationSnapshot?> Build(Guid orderId, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return null;

        var companyAccounts = await _iamOrdersAccountManagementPort.GetByIds(
            [order.ClientAccountId, order.ContractorAccountId],
            ct);
        var clientCompanyName = companyAccounts.TryGetValue(order.ClientAccountId, out var clientAccount)
            ? clientAccount.CompanyName
            : string.Empty;
        var contractorCompanyName = companyAccounts.TryGetValue(order.ContractorAccountId, out var contractorAccount)
            ? contractorAccount.CompanyName
            : string.Empty;

        var workflowStateEntity = await _db.Set<OrderV2ForemanWorkflowStateEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.OrderId == order.Id, ct);
        var workflowState = workflowStateEntity is null
            ? OrderForemanWorkflowStateMachine.CreateDefault()
            : OrderForemanWorkflowStateStore.ToState(workflowStateEntity);

        var historyEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == order.Id && RelevantEventTypes.Contains(x.EventType))
            .OrderBy(x => x.OccurredAt)
            .ThenBy(x => x.Id)
            .Select(x => new SnapshotEventEntry(x.EventType, x.PayloadJson))
            .ToListAsync(ct);
        var orderCreatedPayload = OrdersV2PayloadRules.ParsePayload(
            historyEntries.FirstOrDefault(x => x.EventType == "OrderCreated")?.PayloadJson);
        var location = OrdersV2PayloadRules.ResolveOrderLocation(order.Location, orderCreatedPayload);

        var payload = new SnapshotPayload(
            Order: new SnapshotOrder(
                order.OrderNumber,
                order.ExecutionDate.ToString("yyyy-MM-dd"),
                clientCompanyName,
                contractorCompanyName,
                location),
            Workflow: new SnapshotWorkflow(
                OrderForemanWorkflowWireMapper.ToWire(workflowState.BeforeStatus),
                OrderForemanWorkflowWireMapper.ToWire(workflowState.DuringStatus),
                OrderForemanWorkflowWireMapper.ToWire(workflowState.AfterStatus),
                OrderForemanWorkflowWireMapper.ToWire(workflowState.BeforeApprovalState),
                workflowState.BeforeSubmittedAt?.ToString("O"),
                workflowState.BeforeApprovedByRole.HasValue
                    ? OrdersRoleMapper.ToWire(workflowState.BeforeApprovedByRole.Value)
                    : null,
                workflowState.BeforeApprovedAt?.ToString("O")),
            Events: historyEntries);

        var serialized = JsonSerializer.Serialize(payload);
        var fingerprint = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(serialized)));
        var isCurrent = IsCurrentAfterWorkDocumentationAcceptance(order.BusinessStatus, workflowState);

        return new OrderWorkDocumentationSnapshot(
            Fingerprint: fingerprint,
            IsDraft: !isCurrent);
    }

    private static bool IsCurrentAfterWorkDocumentationAcceptance(
        string businessStatus,
        OrderForemanWorkflowState workflowState)
    {
        if (OrderStatusMapper.TryParse(businessStatus, out var status)
            && status is OrderStatus.WystawianieFaktury or OrderStatus.FakturaWystawiona or OrderStatus.Zamkniete or OrderStatus.Odwolane)
            return true;

        return workflowState.BeforeStatus == ForemanWorkflowStepStatus.Confirmed
               && workflowState.BeforeApprovalState == ForemanApprovalState.Approved
               && workflowState.DuringStatus == ForemanWorkflowStepStatus.Confirmed
               && workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed;
    }

    public sealed record OrderWorkDocumentationSnapshot(string Fingerprint, bool IsDraft);

    private sealed record SnapshotPayload(SnapshotOrder Order, SnapshotWorkflow Workflow, IReadOnlyList<SnapshotEventEntry> Events);
    private sealed record SnapshotOrder(
        string OrderNumber,
        string ExecutionDate,
        string ClientCompanyName,
        string ContractorCompanyName,
        string Location);
    private sealed record SnapshotWorkflow(
        string BeforeStatus,
        string DuringStatus,
        string AfterStatus,
        string BeforeApprovalState,
        string? BeforeSubmittedAt,
        string? BeforeApprovedByRole,
        string? BeforeApprovedAt);
    private sealed record SnapshotEventEntry(string EventType, string? PayloadJson);
}
