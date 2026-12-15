using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record DownloadForemanMediaPreviewQuery(
    Guid OrderId,
    string MediaId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DownloadForemanMediaPreviewQueryHandler(IOrderForemanWorkflowReadPort repository)
    : IRequestHandler<DownloadForemanMediaPreviewQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadForemanMediaPreviewQuery request, CancellationToken cancellationToken)
        => repository.DownloadForemanMediaPreview(request.OrderId, request.MediaId, request.Actor, cancellationToken);
}

public sealed record InitForemanMediaCommand(
    Guid OrderId,
    string ClientMediaId,
    string Context,
    string? ObjectId,
    string? ShotKey,
    string Mime,
    long Size,
    string? Sha256,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class InitForemanMediaCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<InitForemanMediaCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(InitForemanMediaCommand request, CancellationToken cancellationToken)
        => repository.InitMedia(
            request.OrderId,
            request.ClientMediaId.Trim(),
            request.Context.Trim(),
            string.IsNullOrWhiteSpace(request.ObjectId) ? null : request.ObjectId.Trim(),
            string.IsNullOrWhiteSpace(request.ShotKey) ? null : request.ShotKey.Trim(),
            request.Mime.Trim(),
            request.Size,
            string.IsNullOrWhiteSpace(request.Sha256) ? null : request.Sha256.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}

public sealed record UploadForemanMediaContentCommand(
    Guid OrderId,
    string MediaId,
    string ContentType,
    Stream Content,
    long? ContentLength,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class UploadForemanMediaContentCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<UploadForemanMediaContentCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UploadForemanMediaContentCommand request, CancellationToken cancellationToken)
        => repository.UploadMediaContent(
            request.OrderId,
            request.MediaId.Trim(),
            request.ContentType.Trim(),
            request.Content,
            request.ContentLength,
            request.Actor,
            cancellationToken);
}

public sealed record CompleteForemanMediaCommand(
    Guid OrderId,
    string MediaId,
    string? MutationId,
    string? TagKind,
    string? TagValue,
    IReadOnlyList<ForemanPhotoTagDto> AdditionalTags,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CompleteForemanMediaCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<CompleteForemanMediaCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CompleteForemanMediaCommand request, CancellationToken cancellationToken)
        => repository.CompleteMedia(
            request.OrderId,
            request.MediaId.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            string.IsNullOrWhiteSpace(request.TagKind) ? null : request.TagKind.Trim(),
            string.IsNullOrWhiteSpace(request.TagValue) ? null : request.TagValue.Trim(),
            request.AdditionalTags,
            request.Actor,
            cancellationToken);
}

public sealed record CompleteForemanMediaReplacementCommand(
    Guid OrderId,
    string MediaId,
    string ReplacementMediaId,
    string? MutationId,
    string? TagKind,
    string? TagValue,
    IReadOnlyList<ForemanPhotoTagDto> AdditionalTags,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class CompleteForemanMediaReplacementCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<CompleteForemanMediaReplacementCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(CompleteForemanMediaReplacementCommand request, CancellationToken cancellationToken)
        => repository.CompleteMediaReplacement(
            request.OrderId,
            request.MediaId.Trim(),
            request.ReplacementMediaId.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            string.IsNullOrWhiteSpace(request.TagKind) ? null : request.TagKind.Trim(),
            string.IsNullOrWhiteSpace(request.TagValue) ? null : request.TagValue.Trim(),
            request.AdditionalTags,
            request.Actor,
            cancellationToken);
}

public sealed record UpdateForemanMediaTagsCommand(
    Guid OrderId,
    string MediaId,
    string? MutationId,
    string? TagKind,
    string? TagValue,
    IReadOnlyList<ForemanPhotoTagDto> AdditionalTags,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class UpdateForemanMediaTagsCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<UpdateForemanMediaTagsCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UpdateForemanMediaTagsCommand request, CancellationToken cancellationToken)
        => repository.UpdateMediaTags(
            request.OrderId,
            request.MediaId.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            string.IsNullOrWhiteSpace(request.TagKind) ? null : request.TagKind.Trim(),
            string.IsNullOrWhiteSpace(request.TagValue) ? null : request.TagValue.Trim(),
            request.AdditionalTags,
            request.Actor,
            cancellationToken);
}

public sealed record ArchiveForemanMediaCommand(
    Guid OrderId,
    string MediaId,
    string Reason,
    string? ReplacementMediaId,
    string? MutationId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ArchiveForemanMediaCommandHandler(IOrderForemanWorkflowWritePort repository)
    : IRequestHandler<ArchiveForemanMediaCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ArchiveForemanMediaCommand request, CancellationToken cancellationToken)
        => repository.ArchiveMedia(
            request.OrderId,
            request.MediaId.Trim(),
            request.Reason.Trim(),
            string.IsNullOrWhiteSpace(request.ReplacementMediaId) ? null : request.ReplacementMediaId.Trim(),
            string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
            request.Actor,
            cancellationToken);
}
