using System.Text.Json.Nodes;
using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record GetForemanWorkflowQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetForemanWorkflowQueryHandler(IOrderForemanWorkflowReadPort repository)
    : IRequestHandler<GetForemanWorkflowQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetForemanWorkflowQuery request, CancellationToken cancellationToken)
        => repository.GetForemanWorkflow(request.OrderId, request.Actor, cancellationToken);
}

public sealed record GetForemanWorkflowStatusQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class GetForemanWorkflowStatusQueryHandler(IOrderForemanWorkflowReadPort repository)
    : IRequestHandler<GetForemanWorkflowStatusQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GetForemanWorkflowStatusQuery request, CancellationToken cancellationToken)
        => repository.GetForemanWorkflowStatus(request.OrderId, request.Actor, cancellationToken);
}

public sealed record StartForemanBeforeWorkflowCommand(
    Guid OrderId,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class StartForemanBeforeWorkflowCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<StartForemanBeforeWorkflowCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(StartForemanBeforeWorkflowCommand request, CancellationToken cancellationToken)
        => repository.StartBefore(
            request.OrderId,
            request.MutationId,
            request.Actor,
            cancellationToken);
}

public sealed record SubmitForemanBeforeWorkflowCommand(
    Guid OrderId,
    IReadOnlyList<string> ActiveClientMediaIds,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class SubmitForemanBeforeWorkflowCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<SubmitForemanBeforeWorkflowCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(SubmitForemanBeforeWorkflowCommand request, CancellationToken cancellationToken)
        => repository.SubmitBefore(
            request.OrderId,
            request.ActiveClientMediaIds,
            request.MutationId,
            request.Actor,
            cancellationToken);
}

public sealed record SubmitForemanAfterWorkflowCommand(
    Guid OrderId,
    IReadOnlyList<string> ActiveClientMediaIds,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class SubmitForemanAfterWorkflowCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<SubmitForemanAfterWorkflowCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(SubmitForemanAfterWorkflowCommand request, CancellationToken cancellationToken)
        => repository.SubmitAfter(
            request.OrderId,
            request.ActiveClientMediaIds,
            request.MutationId,
            request.Actor,
            cancellationToken);
}

public sealed record FinalizeForemanAfterWorkflowCommand(
    Guid OrderId,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class FinalizeForemanAfterWorkflowCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<FinalizeForemanAfterWorkflowCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(FinalizeForemanAfterWorkflowCommand request, CancellationToken cancellationToken)
        => repository.FinalizeAfter(
            request.OrderId,
            request.MutationId,
            request.Actor,
            cancellationToken);
}

public sealed record CompleteForemanDuringWorkflowCommand(
    Guid OrderId,
    IReadOnlyList<ForemanDuringObjectSnapshotDto> Objects,
    ForemanCroGasSnapshotDto? CroGas,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CompleteForemanDuringWorkflowCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<CompleteForemanDuringWorkflowCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CompleteForemanDuringWorkflowCommand request, CancellationToken cancellationToken)
        => repository.CompleteDuring(
            request.OrderId,
            request.Objects,
            request.CroGas,
            request.MutationId,
            request.Actor,
            cancellationToken);
}

public sealed record SaveForemanDuringCroGasCommand(
    Guid OrderId,
    ForemanCroGasSnapshotDto CroGas,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class SaveForemanDuringCroGasCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<SaveForemanDuringCroGasCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(SaveForemanDuringCroGasCommand request, CancellationToken cancellationToken)
        => repository.SaveDuringCroGas(
            request.OrderId,
            request.CroGas,
            request.MutationId,
            request.Actor,
            cancellationToken);
}

public sealed record ClearForemanDuringCroGasCommand(
    Guid OrderId,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ClearForemanDuringCroGasCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<ClearForemanDuringCroGasCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ClearForemanDuringCroGasCommand request, CancellationToken cancellationToken)
        => repository.ClearDuringCroGas(
            request.OrderId,
            request.MutationId,
            request.Actor,
            cancellationToken);
}

public sealed record AddForemanAdditionalNoteCommand(
    Guid OrderId,
    string Body,
    string MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class AddForemanAdditionalNoteCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<AddForemanAdditionalNoteCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(AddForemanAdditionalNoteCommand request, CancellationToken cancellationToken)
        => repository.AddAdditionalNote(
            request.OrderId,
            request.Body.Trim(),
            request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record DecideForemanAfterPartnerCommand(
    Guid OrderId,
    string Decision,
    string? Note,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DecideForemanAfterPartnerCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<DecideForemanAfterPartnerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DecideForemanAfterPartnerCommand request, CancellationToken cancellationToken)
        => repository.DecideAfter(
            request.OrderId,
            request.Decision.Trim(),
            string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record DecideForemanBeforePartnerCommand(
    Guid OrderId,
    string Decision,
    string? Note,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DecideForemanBeforePartnerCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<DecideForemanBeforePartnerCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DecideForemanBeforePartnerCommand request, CancellationToken cancellationToken)
        => repository.DecideBefore(
            request.OrderId,
            request.Decision.Trim(),
            string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record UpsertForemanDuringObjectCommand(
    Guid OrderId,
    string ObjectId,
    string Name,
    bool IsClientWarehouse,
    bool IsMissingOnStore,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class UpsertForemanDuringObjectCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<UpsertForemanDuringObjectCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpsertForemanDuringObjectCommand request, CancellationToken cancellationToken)
        => repository.UpsertDuringObject(
            request.OrderId,
            request.ObjectId.Trim(),
            request.Name.Trim(),
            request.IsClientWarehouse,
            request.IsMissingOnStore,
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record CancelForemanDuringObjectCommand(
    Guid OrderId,
    string ObjectId,
    string Reason,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CancelForemanDuringObjectCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<CancelForemanDuringObjectCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CancelForemanDuringObjectCommand request, CancellationToken cancellationToken)
        => repository.CancelDuringObject(
            request.OrderId,
            request.ObjectId.Trim(),
            request.Reason.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record RestoreForemanDuringObjectCommand(
    Guid OrderId,
    string ObjectId,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class RestoreForemanDuringObjectCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<RestoreForemanDuringObjectCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(RestoreForemanDuringObjectCommand request, CancellationToken cancellationToken)
        => repository.RestoreDuringObject(
            request.OrderId,
            request.ObjectId.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record DeleteForemanDuringObjectCommand(
    Guid OrderId,
    string ObjectId,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DeleteForemanDuringObjectCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<DeleteForemanDuringObjectCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DeleteForemanDuringObjectCommand request, CancellationToken cancellationToken)
        => repository.DeleteDuringObject(
            request.OrderId,
            request.ObjectId.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record UpsertForemanDuringShotCommand(
    Guid OrderId,
    string ObjectId,
    string ShotKey,
    string? ClientPhotoId,
    string? MediaId,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class UpsertForemanDuringShotCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<UpsertForemanDuringShotCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpsertForemanDuringShotCommand request, CancellationToken cancellationToken)
        => repository.UpsertDuringShot(
            request.OrderId,
            request.ObjectId.Trim(),
            request.ShotKey.Trim(),
            string.IsNullOrWhiteSpace(request.ClientPhotoId) ? null : request.ClientPhotoId.Trim(),
            string.IsNullOrWhiteSpace(request.MediaId) ? null : request.MediaId.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record ReportForemanTowarIssueCommand(
    Guid OrderId,
    int PhotosCount,
    string? Note,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ReportForemanTowarIssueCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<ReportForemanTowarIssueCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ReportForemanTowarIssueCommand request, CancellationToken cancellationToken)
        => repository.ReportTowarIssue(
            request.OrderId,
            request.PhotosCount,
            string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record ReportForemanScopeIssueCommand(
    Guid OrderId,
    string ScopeType,
    int PhotosCount,
    string? Note,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ReportForemanScopeIssueCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<ReportForemanScopeIssueCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ReportForemanScopeIssueCommand request, CancellationToken cancellationToken)
        => repository.ReportScopeIssue(
            request.OrderId,
            request.ScopeType.Trim(),
            request.PhotosCount,
            string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record DecideForemanScopeIssueCommand(
    Guid OrderId,
    string RequestId,
    string Decision,
    string? Note,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DecideForemanScopeIssueCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<DecideForemanScopeIssueCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DecideForemanScopeIssueCommand request, CancellationToken cancellationToken)
        => repository.DecideScopeIssue(
            request.OrderId,
            request.RequestId.Trim(),
            request.Decision.Trim(),
            string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record MobileSyncBatchMutation(
    string MutationId,
    Guid OrderId,
    string Type,
    string? DeviceId,
    string? CreatedAt,
    JsonObject? Payload,
    long? BaseVersion);

public sealed record ForemanDuringObjectSnapshotDto(
    string ObjectId,
    ForemanDuringShotSnapshotDto Front,
    ForemanDuringShotSnapshotDto Left,
    ForemanDuringShotSnapshotDto Right,
    ForemanDuringShotSnapshotDto Back,
    IReadOnlyList<ForemanDuringExtraPhotoSnapshotDto> ExtraPhotos,
    bool IsMissingOnStore = false,
    string CompletionMode = "photos",
    string? CancellationReason = null);

public sealed record ForemanDuringShotSnapshotDto(
    string? ClientPhotoId,
    string? MediaId);

public sealed record ForemanDuringExtraPhotoSnapshotDto(
    string? ClientPhotoId,
    string? MediaId);

public sealed record SubmitMobileSyncBatchCommand(
    IReadOnlyList<MobileSyncBatchMutation> Mutations,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class SubmitMobileSyncBatchCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<SubmitMobileSyncBatchCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(SubmitMobileSyncBatchCommand request, CancellationToken cancellationToken)
        => repository.ProcessMobileSyncBatch(request.Mutations, request.Actor, cancellationToken);
}
