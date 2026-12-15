using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class OrderForemanWorkflowStateStore
{
    private static readonly string[] BackfillEventTypes =
    [
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.MediaCompleted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.BeforeStarted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.MediaArchived),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.BeforeSubmitted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.BeforePartnerDecided),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.DuringCompleted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.AfterSubmitted),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.AfterPartnerDecided),
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.AfterFinalized),
    ];

    public static async Task<OrderV2ForemanWorkflowStateEntity> GetOrCreate(
        DbContext db,
        OrderV2OrderEntity order,
        CancellationToken ct)
    {
        var existing = await db.Set<OrderV2ForemanWorkflowStateEntity>()
            .SingleOrDefaultAsync(x => x.OrderId == order.Id, ct);
        if (existing is not null)
        {
            return existing;
        }

        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(
                x => x.OrderId == order.Id
                     && BackfillEventTypes.Contains(x.EventType))
            .OrderBy(x => x.OccurredAt)
            .ThenBy(x => x.Id)
            .ToListAsync(ct);

        var state = Backfill(order.BusinessStatus, history);
        var now = DateTimeOffset.UtcNow;
        var entity = new OrderV2ForemanWorkflowStateEntity
        {
            OrderId = order.Id,
            CreatedAt = now,
            UpdatedAt = now,
        };
        Apply(entity, state, now);
        db.Set<OrderV2ForemanWorkflowStateEntity>().Add(entity);
        await db.SaveChangesAsync(ct);
        return entity;
    }

    public static OrderForemanWorkflowState ToState(OrderV2ForemanWorkflowStateEntity entity)
        => OrderForemanWorkflowStatePersistenceMapper.FromEntity(entity).State;

    public static void Apply(
        OrderV2ForemanWorkflowStateEntity entity,
        OrderForemanWorkflowState state,
        DateTimeOffset updatedAt)
    {
        OrderForemanWorkflowStatePersistenceMapper.ApplyToEntity(entity, state);
        entity.UpdatedAt = updatedAt;
        if (entity.CreatedAt == default)
        {
            entity.CreatedAt = updatedAt;
        }
    }

    internal static OrderForemanWorkflowState Backfill(
        string businessStatus,
        IReadOnlyList<OrderV2HistoryEntryEntity> history)
    {
        var state = OrderForemanWorkflowStateMachine.CreateDefault();
        var activeBeforeMedia = new HashSet<string>(StringComparer.Ordinal);
        var activeAfterMedia = new HashSet<string>(StringComparer.Ordinal);

        foreach (var entry in history)
        {
            if (!ForemanHistoryEventKindPersistenceMapper.TryParse(entry.EventType, out var eventKind))
                continue;

            switch (eventKind)
            {
                case ForemanHistoryEventKind.BeforeStarted:
                    state = OrderForemanWorkflowStateMachine.ApplyBeforeStarted(state, entry.OccurredAt);
                    break;
                case ForemanHistoryEventKind.MediaCompleted:
                {
                    var context = TryReadPayloadString(entry.PayloadJson, "context");
                    var mediaId = TryReadPayloadString(entry.PayloadJson, "mediaId");
                    if (ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(context, out var parsedContext)
                        && parsedContext == ForemanMediaContext.Before)
                    {
                        if (!string.IsNullOrWhiteSpace(mediaId))
                            activeBeforeMedia.Add(mediaId);
                        state = OrderForemanWorkflowStateMachine.ApplyBeforeMediaCompleted(state, entry.OccurredAt);
                    }
                    else if (parsedContext == ForemanMediaContext.After)
                    {
                        if (!string.IsNullOrWhiteSpace(mediaId))
                            activeAfterMedia.Add(mediaId);
                        state = OrderForemanWorkflowStateMachine.ApplyAfterMediaCompleted(state, entry.OccurredAt);
                    }

                    break;
                }
                case ForemanHistoryEventKind.MediaArchived:
                {
                    var context = TryReadPayloadString(entry.PayloadJson, "context");
                    var mediaId = TryReadPayloadString(entry.PayloadJson, "mediaId");
                    if (ForemanWorkflowVocabularyWireMapper.TryParseMediaContext(context, out var parsedContext)
                        && parsedContext == ForemanMediaContext.Before)
                    {
                        if (!string.IsNullOrWhiteSpace(mediaId))
                            activeBeforeMedia.Remove(mediaId);
                        state = OrderForemanWorkflowStateMachine.ApplyBeforeMediaArchived(state, activeBeforeMedia.Count, entry.OccurredAt);
                    }
                    else if (parsedContext == ForemanMediaContext.After)
                    {
                        if (!string.IsNullOrWhiteSpace(mediaId))
                            activeAfterMedia.Remove(mediaId);
                        state = OrderForemanWorkflowStateMachine.ApplyAfterMediaArchived(state, activeAfterMedia.Count, entry.OccurredAt);
                    }

                    break;
                }
                case ForemanHistoryEventKind.BeforeSubmitted:
                    state = OrderForemanWorkflowStateMachine.ApplyBeforeSubmitted(state, entry.OccurredAt);
                    break;
                case ForemanHistoryEventKind.BeforePartnerDecided:
                    state = OrderForemanWorkflowStateMachine.ApplyBeforeDecision(
                        state,
                        OrdersRoleMapper.TryParse(entry.ActorRole, out var role) ? role : null,
                        ParseBackfillDecision(TryReadPayloadString(entry.PayloadJson, "decision")),
                        entry.OccurredAt);
                    break;
                case ForemanHistoryEventKind.DuringCompleted:
                    state = OrderForemanWorkflowStateMachine.ApplyDuringCompleted(state, entry.OccurredAt);
                    break;
                case ForemanHistoryEventKind.AfterSubmitted:
                    state = OrderForemanWorkflowStateMachine.ApplyAfterSubmitted(state, entry.OccurredAt);
                    break;
                case ForemanHistoryEventKind.AfterPartnerDecided:
                    state = OrderForemanWorkflowStateMachine.ApplyAfterDecision(
                        state,
                        ParseBackfillDecision(TryReadPayloadString(entry.PayloadJson, "decision")),
                        entry.OccurredAt);
                    break;
                case ForemanHistoryEventKind.AfterFinalized:
                    state = OrderForemanWorkflowStateMachine.ApplyAfterFinalized(state, entry.OccurredAt);
                    break;
            }
        }

        if (OrderStatusMapper.TryParse(businessStatus, out var status)
            && status is OrderStatus.WystawianieFaktury or OrderStatus.FakturaWystawiona or OrderStatus.Zamkniete or OrderStatus.Odwolane)
        {
            state = state with
            {
                CurrentStep = ForemanWorkflowStep.Done,
                BeforeStatus = state.BeforeStatus == ForemanWorkflowStepStatus.NotStarted ? ForemanWorkflowStepStatus.Confirmed : state.BeforeStatus,
                DuringStatus = state.DuringStatus == ForemanWorkflowStepStatus.NotStarted ? ForemanWorkflowStepStatus.Confirmed : state.DuringStatus,
                AfterStatus = state.AfterStatus == ForemanWorkflowStepStatus.NotStarted ? ForemanWorkflowStepStatus.Confirmed : state.AfterStatus,
            };
        }

        return state;
    }

    private static ForemanDecision ParseBackfillDecision(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return ForemanDecision.Approved;

        return OrderForemanWorkflowWireMapper.TryParseDecision(value, out var decision)
            ? decision
            : ForemanDecision.Rejected;
    }

    private static string? TryReadPayloadString(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
        {
            return null;
        }

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
            {
                return null;
            }

            return property.ValueKind == JsonValueKind.String ? property.GetString() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
