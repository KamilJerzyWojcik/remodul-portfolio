using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.WorkDocumentation;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersApproveWorkDocumentationCommandHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    OrderWorkDocumentationDocumentStateReader workDocumentationDocumentStateReader,
    OrderCroGasCompletionStateReader croGasCompletionStateReader,
    OrderWorkDocumentationSnapshotService workDocumentationSnapshotService)
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrderWorkDocumentationDocumentStateReader _workDocumentationDocumentStateReader = workDocumentationDocumentStateReader;
    private readonly OrderCroGasCompletionStateReader _croGasCompletionStateReader = croGasCompletionStateReader;
    private readonly OrderWorkDocumentationSnapshotService _workDocumentationSnapshotService = workDocumentationSnapshotService;

    public async Task<OrdersUseCaseResult> Approve(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        var actorFailure = OrdersWorkDocumentationDecisionResults.ToFailure(
            ApproveWorkDocumentationUseCase.ValidateActor(actor.Role),
            actor,
            "orders",
            "approve-work-documentation");
        if (actorFailure is not null)
            return actorFailure;

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "approve-work-documentation");

        var sealState = await _workDocumentationDocumentStateReader.GetSealState(order.Id, ct);

        var generatedPdf = await LoadLatestGeneratedWorkDocumentationPdf(order.Id, ct);
        var croGasState = await _croGasCompletionStateReader.Read(order.Id, ct);
        var approvalDecision = ApproveWorkDocumentationUseCase.Validate(
            sealState.ToApprovalInput(actor.Role, croGasState.RequiresCoordinatorCompletion));
        var approvalFailure = OrdersWorkDocumentationDecisionResults.ToFailure(
            approvalDecision,
            actor,
            "orders",
            "approve-work-documentation");
        if (approvalFailure is not null)
            return approvalFailure;

        generatedPdf ??= sealState.GeneratedPdf;
        if (generatedPdf is null)
            return Conflict("VALIDATION_WORK_DOCUMENTATION_GENERATED_PDF_REQUIRED", ("generatedWorkDocumentationPdf", "Required."));

        var snapshot = await _workDocumentationSnapshotService.Build(order.Id, ct);
        if (snapshot is null)
            return NotFound("ORDER_NOT_FOUND");

        var approvedAtUtc = DateTimeOffset.UtcNow;
        var historyEntryId = Guid.NewGuid();
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = historyEntryId,
            OrderId = order.Id,
            OccurredAt = approvedAtUtc,
            EventType = WorkDocumentationVocabulary.ToWire(WorkDocumentationEventKind.CoordinatorApproved),
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                approvedAtUtc = approvedAtUtc.ToString("O"),
                approvedByUserId = actor.AccountId,
                approvedSourceFingerprint = snapshot.Fingerprint,
            }),
        });

        order.UpdatedAt = approvedAtUtc;
        await _db.SaveChangesAsync(ct);

        var response = new WorkDocumentationApprovalResponse(
            State: "approved",
            ApprovedAtUtc: approvedAtUtc.ToString("O"),
            ApprovedByUserId: actor.AccountId,
            ApprovedSourceFingerprint: snapshot.Fingerprint,
            IsValid: true);

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private Task<GeneratedWorkDocumentationPdfRecord?> LoadLatestGeneratedWorkDocumentationPdf(Guid orderId, CancellationToken ct)
        => _workDocumentationDocumentStateReader.LoadLatestGeneratedWorkDocumentationPdf(orderId, ct);

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = resource },
                        new { field = "action", message = action },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code, params (string Field, string Message)[] fieldErrors)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status409Conflict));

}
