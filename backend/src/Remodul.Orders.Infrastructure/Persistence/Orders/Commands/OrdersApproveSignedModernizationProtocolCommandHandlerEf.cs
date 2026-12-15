using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

// Coordinator-only handler. Flips the latest signed submission's review
// status to "approved" by appending a history snapshot — pre-condition
// for downstream MarkInvoiceIssued cutover (Slice 4).
public sealed class OrdersApproveSignedModernizationProtocolCommandHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    ModernizationProtocolStateReader stateReader)
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly ModernizationProtocolStateReader _stateReader = stateReader;

    public async Task<OrdersUseCaseResult> ApproveSignedModernizationProtocol(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return Forbidden(actor, "approve-signed-modernization-protocol");

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return Forbidden(actor, "approve-signed-modernization-protocol");

        var state = await _stateReader.Read(order.Id, ct);
        if (!state.HasSignedSubmission)
            return Conflict("MODERNIZATION_PROTOCOL_NOT_UPLOADED");

        if (!state.IsPending)
            return Conflict("MODERNIZATION_PROTOCOL_NOT_PENDING");

        var approvedAtUtc = DateTimeOffset.UtcNow;

        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = order.Id,
            OccurredAt = approvedAtUtc,
            EventType = ModernizationProtocolVocabulary.HistoryEventType,
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = JsonSerializer.Serialize(new
            {
                generated = new
                {
                    fileName = state.GeneratedFileName,
                    storedPath = state.GeneratedStoredPath,
                    generatedAtUtc = state.GeneratedAtUtc,
                },
                signedSubmission = new
                {
                    submissionId = state.SignedSubmissionId,
                    kind = state.SignedPackageKind,
                    filesCount = state.SignedFilesCount,
                    fileName = state.SignedFileName,
                    storedPath = state.SignedStoredPath,
                    attachments = state.SignedAttachments.Select(attachment => new
                    {
                        fileName = attachment.FileName,
                        storedPath = attachment.StoredPath,
                        contentType = attachment.ContentType,
                        uploadedAtUtc = attachment.UploadedAtUtc,
                    }).ToList(),
                    submittedAtUtc = state.SignedSubmittedAtUtc,
                    reviewStatus = ModernizationProtocolVocabulary.ReviewStatusApproved,
                    approvedAtUtc = approvedAtUtc.ToString("O"),
                    approvedByAccountId = actor.AccountId,
                },
            }),
        });

        order.UpdatedAt = approvedAtUtc;
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(Results.Ok(new
        {
            submissionId = state.SignedSubmissionId,
            reviewStatus = ModernizationProtocolVocabulary.ReviewStatusApproved,
            approvedAtUtc = approvedAtUtc.ToString("O"),
        }));
    }

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult Forbidden(OrdersActorContext actor, string action)
        => new OrdersUseCaseResult.Forbidden(Results.Json(new
        {
            code = "PERMISSION_DENIED",
            fieldErrors = Array.Empty<object>(),
            actor = new { actor.AccountId, role = actor.RoleWire },
            resource = "orders",
            action,
        }, statusCode: StatusCodes.Status403Forbidden));
}
