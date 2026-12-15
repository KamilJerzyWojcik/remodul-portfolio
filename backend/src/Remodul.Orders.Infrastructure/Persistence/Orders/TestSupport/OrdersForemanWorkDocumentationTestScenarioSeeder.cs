using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.TestSupport;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;
using static Remodul.Orders.Infrastructure.Persistence.TestSupport.OrdersForemanWorkDocumentationHistoryBuilder;

namespace Remodul.Orders.Infrastructure.Persistence.TestSupport;

public sealed class OrdersForemanWorkDocumentationTestScenarioSeeder(
    DbContext dbContext,
    IOrderForemanMediaStorage mediaStorage,
    OrdersRealtimeNotificationFactory realtimeNotificationFactory,
    IOrdersRealtimePublisher realtimePublisher)
{
    private static readonly ForemanHistoryEventKind[] SeedEventKinds =
    [
        ForemanHistoryEventKind.MediaCompleted,
        ForemanHistoryEventKind.MediaArchived,
        ForemanHistoryEventKind.MediaTagsUpdated,
        ForemanHistoryEventKind.BeforeSubmitted,
        ForemanHistoryEventKind.BeforePartnerDecided,
        ForemanHistoryEventKind.DuringObjectUpserted,
        ForemanHistoryEventKind.DuringShotUpserted,
        ForemanHistoryEventKind.DuringCompleted,
        ForemanHistoryEventKind.AfterSubmitted,
        ForemanHistoryEventKind.AfterPartnerDecided,
    ];

    private static readonly string WorkerRole = OrdersRoleMapper.ToWire(OrdersRole.Pracownik);
    private static readonly string CoordinatorRole = OrdersRoleMapper.ToWire(OrdersRole.Koordynator);

    public Task<OrdersTestSeedFailure?> Seed(
        Guid orderId,
        OrdersForemanWorkDocumentationTestScenario scenario,
        CancellationToken cancellationToken)
        => scenario switch
        {
            OrdersForemanWorkDocumentationTestScenario.Completed => SeedWorkDocumentation(
                orderId,
                approveBefore: true,
                approveAfter: true,
                deferCroToCoordinator: false,
                cancellationToken),
            OrdersForemanWorkDocumentationTestScenario.PendingBefore => SeedWorkDocumentation(
                orderId,
                approveBefore: false,
                approveAfter: false,
                deferCroToCoordinator: false,
                cancellationToken),
            OrdersForemanWorkDocumentationTestScenario.PendingBeforeReview => SeedBeforeReview(orderId, cancellationToken),
            OrdersForemanWorkDocumentationTestScenario.DeferredCro => SeedWorkDocumentation(
                orderId,
                approveBefore: true,
                approveAfter: false,
                deferCroToCoordinator: true,
                cancellationToken),
            _ => Task.FromResult<OrdersTestSeedFailure?>(new OrdersTestSeedFailure("INVALID_FOREMAN_WORK_DOCUMENTATION_SCENARIO")),
        };

    private async Task<OrdersTestSeedFailure?> SeedBeforeReview(
        Guid orderId,
        CancellationToken cancellationToken)
    {
        var order = await LoadOrder(orderId, cancellationToken);
        if (order is null)
            return new OrdersTestSeedFailure("ORDER_NOT_FOUND");

        await DeleteSeedHistory(orderId, cancellationToken);

        var history = dbContext.Set<OrderV2HistoryEntryEntity>();
        var baseTime = DateTimeOffset.UtcNow.AddMinutes(-30);
        var beforePhotoIds = new List<string>();

        for (var index = 1; index <= 3; index++)
        {
            var mediaId = $"before-review-{index}";
            beforePhotoIds.Add(mediaId);
            history.Add(await BuildCompletedMediaEntry(
                orderId,
                baseTime.AddMinutes(index),
                mediaId,
                ForemanMediaContext.Before,
                mediaId,
                objectId: null,
                shotKey: null,
                tagValue: ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before),
                cancellationToken));
        }

        history.Add(BuildHistoryEntry(
            orderId,
            baseTime.AddMinutes(4),
            ForemanHistoryEventKind.BeforeSubmitted,
            WorkerRole,
            new
            {
                submittedBy = WorkerRole,
                activeClientMediaIds = beforePhotoIds,
                mutationId = "seed-before-review-submit",
            }));

        var workflowState = await GetOrCreateWorkflowState(orderId, baseTime, cancellationToken);
        workflowState.Version = 1;
        workflowState.CurrentStep = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStep.Before);
        workflowState.BeforeStatus = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStepStatus.Submitted);
        workflowState.DuringStatus = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStepStatus.NotStarted);
        workflowState.AfterStatus = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStepStatus.NotStarted);
        workflowState.BeforeApprovalState = OrderForemanWorkflowWireMapper.ToWire(ForemanApprovalState.Pending);
        workflowState.BeforeSubmittedAt = baseTime.AddMinutes(4);
        workflowState.BeforeApprovedByRole = null;
        workflowState.BeforeApprovedAt = null;
        workflowState.UpdatedAt = baseTime.AddMinutes(4);

        order.UpdatedAt = baseTime.AddMinutes(4);
        await dbContext.SaveChangesAsync(cancellationToken);
        await realtimePublisher.PublishOrderChanged(await realtimeNotificationFactory.CreateWorkflowChanged(orderId, cancellationToken), cancellationToken);
        return null;
    }

    private async Task<OrdersTestSeedFailure?> SeedWorkDocumentation(
        Guid orderId,
        bool approveBefore,
        bool approveAfter,
        bool deferCroToCoordinator,
        CancellationToken cancellationToken)
    {
        var order = await LoadOrder(orderId, cancellationToken);
        if (order is null)
            return new OrdersTestSeedFailure("ORDER_NOT_FOUND");

        await DeleteSeedHistory(orderId, cancellationToken);

        var history = dbContext.Set<OrderV2HistoryEntryEntity>();
        var baseTime = DateTimeOffset.UtcNow.AddMinutes(-30);
        var beforePhotoIds = new List<string>();

        for (var index = 1; index <= 3; index++)
        {
            var mediaId = $"before-{index}";
            beforePhotoIds.Add(mediaId);
            history.Add(await BuildCompletedMediaEntry(
                orderId,
                baseTime.AddMinutes(index),
                mediaId,
                ForemanMediaContext.Before,
                mediaId,
                objectId: null,
                shotKey: null,
                tagValue: ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before),
                cancellationToken));
        }

        history.Add(BuildHistoryEntry(
            orderId,
            baseTime.AddMinutes(4),
            ForemanHistoryEventKind.BeforeSubmitted,
            WorkerRole,
            new
            {
                submittedBy = WorkerRole,
                activeClientMediaIds = beforePhotoIds,
                mutationId = "seed-before-submit",
            }));

        if (approveBefore)
        {
            history.Add(BuildHistoryEntry(
                orderId,
                baseTime.AddMinutes(5),
                ForemanHistoryEventKind.BeforePartnerDecided,
                CoordinatorRole,
                new
                {
                    decision = OrderForemanWorkflowWireMapper.ToWire(ForemanDecision.Approved),
                    note = "",
                    mutationId = "seed-before-approved",
                }));
        }

        var warehouseObject = await dbContext.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.TransportToWarehouse)
            .OrderBy(x => x.Sequence)
            .ThenBy(x => x.CreatedAt)
            .ThenBy(x => x.Id)
            .Select(x => new { x.Id, x.Name })
            .FirstOrDefaultAsync(cancellationToken);
        var duringObjectId = warehouseObject?.Id.ToString("D") ?? "seed-object-1";
        var duringObjectName = warehouseObject?.Name ?? "Szafa terenowa";

        history.Add(BuildHistoryEntry(
            orderId,
            baseTime.AddMinutes(6),
            ForemanHistoryEventKind.DuringObjectUpserted,
            WorkerRole,
            new
            {
                objectId = duringObjectId,
                name = duringObjectName,
                isClientWarehouse = warehouseObject is not null,
                warehouseObjectId = warehouseObject?.Id,
                mutationId = "seed-during-object",
            }));

        var duringMediaByShot = new Dictionary<ForemanShotKey, string>();
        foreach (var (shotKey, minuteOffset) in RequiredDuringShots())
        {
            var shotWire = ForemanWorkflowVocabularyWireMapper.ToWire(shotKey);
            var mediaId = $"{duringObjectId}-{shotWire}";
            duringMediaByShot[shotKey] = mediaId;

            history.Add(await BuildCompletedMediaEntry(
                orderId,
                baseTime.AddMinutes(minuteOffset),
                mediaId,
                ForemanMediaContext.During,
                mediaId,
                duringObjectId,
                shotKey,
                shotWire,
                cancellationToken));

            history.Add(BuildHistoryEntry(
                orderId,
                baseTime.AddMinutes(minuteOffset).AddSeconds(10),
                ForemanHistoryEventKind.DuringShotUpserted,
                WorkerRole,
                new
                {
                    objectId = duringObjectId,
                    shotKey = shotWire,
                    clientPhotoId = mediaId,
                    mediaId,
                    mutationId = $"seed-during-shot-{shotWire}",
                }));
        }

        history.Add(BuildHistoryEntry(
            orderId,
            baseTime.AddMinutes(11),
            ForemanHistoryEventKind.DuringCompleted,
            WorkerRole,
            new
            {
                completedBy = WorkerRole,
                objects = new[]
                {
                    new
                    {
                        objectId = duringObjectId,
                        front = ShotPhoto(duringMediaByShot, ForemanShotKey.Front),
                        left = ShotPhoto(duringMediaByShot, ForemanShotKey.Left),
                        right = ShotPhoto(duringMediaByShot, ForemanShotKey.Right),
                        back = ShotPhoto(duringMediaByShot, ForemanShotKey.Back),
                        extraPhotos = Array.Empty<object>(),
                    },
                },
                croGas = deferCroToCoordinator
                    ? new
                    {
                        mode = ForemanWorkflowVocabularyWireMapper.ToWire(ForemanCroGasMode.DeferredToCoordinator),
                        quantityKg = (string?)null,
                    }
                    : null,
                mutationId = "seed-during-complete",
            }));

        var afterPhotoIds = new List<string>();
        for (var index = 1; index <= 2; index++)
        {
            var mediaId = $"after-{index}";
            afterPhotoIds.Add(mediaId);
            history.Add(await BuildCompletedMediaEntry(
                orderId,
                baseTime.AddMinutes(11 + index),
                mediaId,
                ForemanMediaContext.After,
                mediaId,
                objectId: null,
                shotKey: null,
                tagValue: ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.After),
                cancellationToken));
        }

        history.Add(BuildHistoryEntry(
            orderId,
            baseTime.AddMinutes(14),
            ForemanHistoryEventKind.AfterSubmitted,
            WorkerRole,
            new
            {
                submittedBy = WorkerRole,
                activeClientMediaIds = afterPhotoIds,
                mutationId = "seed-after-submit",
            }));

        if (approveAfter)
        {
            history.Add(BuildHistoryEntry(
                orderId,
                baseTime.AddMinutes(15),
                ForemanHistoryEventKind.AfterPartnerDecided,
                CoordinatorRole,
                new
                {
                    decision = OrderForemanWorkflowWireMapper.ToWire(ForemanDecision.Approved),
                    note = "",
                    mutationId = "seed-after-approved",
                }));
        }

        var workflowState = await GetOrCreateWorkflowState(orderId, baseTime, cancellationToken);
        workflowState.Version = approveAfter ? 8 : 6;
        workflowState.CurrentStep = OrderForemanWorkflowWireMapper.ToWire(
            approveAfter ? ForemanWorkflowStep.Done : ForemanWorkflowStep.After);
        workflowState.BeforeStatus = OrderForemanWorkflowWireMapper.ToWire(
            approveBefore ? ForemanWorkflowStepStatus.Confirmed : ForemanWorkflowStepStatus.Submitted);
        workflowState.DuringStatus = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStepStatus.Confirmed);
        workflowState.AfterStatus = OrderForemanWorkflowWireMapper.ToWire(
            approveAfter ? ForemanWorkflowStepStatus.Confirmed : ForemanWorkflowStepStatus.Submitted);
        workflowState.BeforeApprovalState = OrderForemanWorkflowWireMapper.ToWire(
            approveBefore ? ForemanApprovalState.Approved : ForemanApprovalState.Pending);
        workflowState.BeforeSubmittedAt = baseTime.AddMinutes(4);
        workflowState.BeforeApprovedByRole = approveBefore ? CoordinatorRole : null;
        workflowState.BeforeApprovedAt = approveBefore ? baseTime.AddMinutes(5) : null;
        workflowState.UpdatedAt = approveAfter ? baseTime.AddMinutes(15) : baseTime.AddMinutes(14);

        order.UpdatedAt = workflowState.UpdatedAt;
        await dbContext.SaveChangesAsync(cancellationToken);
        await realtimePublisher.PublishOrderChanged(await realtimeNotificationFactory.CreateWorkflowChanged(orderId, cancellationToken), cancellationToken);
        return null;
    }

    private async Task<OrderV2OrderEntity?> LoadOrder(Guid orderId, CancellationToken cancellationToken)
        => await dbContext.Set<OrderV2OrderEntity>()
            .SingleOrDefaultAsync(x => x.Id == orderId, cancellationToken);

    private async Task DeleteSeedHistory(Guid orderId, CancellationToken cancellationToken)
    {
        var eventTypes = SeedEventKinds
            .Select(ForemanHistoryEventKindPersistenceMapper.ToWire)
            .ToArray();

        await dbContext.Set<OrderV2ForemanMutationLogEntity>()
            .Where(x => x.OrderId == orderId && eventTypes.Contains(x.EventType))
            .ExecuteDeleteAsync(cancellationToken);

        await dbContext.Set<OrderV2HistoryEntryEntity>()
            .Where(x => x.OrderId == orderId && eventTypes.Contains(x.EventType))
            .ExecuteDeleteAsync(cancellationToken);
    }

    private async Task<OrderV2ForemanWorkflowStateEntity> GetOrCreateWorkflowState(
        Guid orderId,
        DateTimeOffset baseTime,
        CancellationToken cancellationToken)
    {
        var workflowState = await dbContext.Set<OrderV2ForemanWorkflowStateEntity>()
            .SingleOrDefaultAsync(x => x.OrderId == orderId, cancellationToken);
        if (workflowState is not null)
            return workflowState;

        workflowState = new OrderV2ForemanWorkflowStateEntity
        {
            OrderId = orderId,
            CreatedAt = baseTime.AddMinutes(1),
        };
        dbContext.Set<OrderV2ForemanWorkflowStateEntity>().Add(workflowState);
        return workflowState;
    }

    private async Task<OrderV2HistoryEntryEntity> BuildCompletedMediaEntry(
        Guid orderId,
        DateTimeOffset occurredAt,
        string mediaId,
        ForemanMediaContext context,
        string clientMediaId,
        string? objectId,
        ForemanShotKey? shotKey,
        string tagValue,
        CancellationToken cancellationToken)
        => await OrdersForemanWorkDocumentationHistoryBuilder.BuildCompletedMediaEntry(
            mediaStorage,
            orderId,
            occurredAt,
            mediaId,
            context,
            clientMediaId,
            objectId,
            shotKey,
            tagValue,
            WorkerRole,
            cancellationToken);
}
