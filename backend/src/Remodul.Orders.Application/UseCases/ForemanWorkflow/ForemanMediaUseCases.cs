using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class ForemanMediaUseCases(
    ForemanMediaInitUseCase initUseCase,
    ForemanMediaContentUseCase contentUseCase,
    ForemanMediaCompletionUseCase completionUseCase,
    ForemanMediaArchiveUseCase archiveUseCase)
{
    public Task<OrdersUseCaseResult> InitMedia(
        Guid orderId,
        string clientMediaId,
        string context,
        string? objectId,
        string? shotKey,
        string mime,
        long size,
        string? sha256,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => initUseCase.InitMedia(orderId, clientMediaId, context, objectId, shotKey, mime, size, sha256, mutationId, actor, ct);

    public Task<OrdersUseCaseResult> UploadMediaContent(
        Guid orderId,
        string mediaId,
        string contentType,
        Stream content,
        long? contentLength,
        OrdersActorContext actor,
        CancellationToken ct)
        => contentUseCase.UploadMediaContent(orderId, mediaId, contentType, content, contentLength, actor, ct);

    public Task<OrdersUseCaseResult> CompleteMedia(
        Guid orderId,
        string mediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct)
        => completionUseCase.CompleteMedia(orderId, mediaId, mutationId, tagKind, tagValue, additionalTags, actor, ct);

    public Task<OrdersUseCaseResult> CompleteMediaReplacement(
        Guid orderId,
        string mediaId,
        string replacementMediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct)
        => completionUseCase.CompleteMediaReplacement(orderId, mediaId, replacementMediaId, mutationId, tagKind, tagValue, additionalTags, actor, ct);

    public Task<OrdersUseCaseResult> UpdateMediaTags(
        Guid orderId,
        string mediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct)
        => archiveUseCase.UpdateMediaTags(orderId, mediaId, mutationId, tagKind, tagValue, additionalTags, actor, ct);

    public Task<OrdersUseCaseResult> ArchiveMedia(
        Guid orderId,
        string mediaId,
        string reason,
        string? replacementMediaId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => archiveUseCase.ArchiveMedia(orderId, mediaId, reason, replacementMediaId, mutationId, actor, ct);
}
