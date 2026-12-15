using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrderForemanWorkflowWritePort
{
    Task<OrdersUseCaseResult> InitMedia(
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
        CancellationToken ct);

    Task<OrdersUseCaseResult> UploadMediaContent(
        Guid orderId,
        string mediaId,
        string contentType,
        Stream content,
        long? contentLength,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> CompleteMedia(
        Guid orderId,
        string mediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> CompleteMediaReplacement(
        Guid orderId,
        string mediaId,
        string replacementMediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> UpdateMediaTags(
        Guid orderId,
        string mediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> ArchiveMedia(
        Guid orderId,
        string mediaId,
        string reason,
        string? replacementMediaId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> UpsertDuringObject(
        Guid orderId,
        string objectId,
        string name,
        bool isClientWarehouse,
        bool isMissingOnStore,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> CancelDuringObject(
        Guid orderId,
        string objectId,
        string reason,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> RestoreDuringObject(
        Guid orderId,
        string objectId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DeleteDuringObject(
        Guid orderId,
        string objectId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> UpsertDuringShot(
        Guid orderId,
        string objectId,
        string shotKey,
        string? clientPhotoId,
        string? mediaId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> ReportTowarIssue(
        Guid orderId,
        int photosCount,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> ReportScopeIssue(
        Guid orderId,
        string scopeType,
        int photosCount,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DecideScopeIssue(
        Guid orderId,
        string requestId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> ProcessMobileSyncBatch(
        IReadOnlyList<MobileSyncBatchMutation> mutations,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> StartBefore(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> SubmitBefore(
        Guid orderId,
        IReadOnlyList<string> activeClientMediaIds,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> SubmitAfter(
        Guid orderId,
        IReadOnlyList<string> activeClientMediaIds,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> FinalizeAfter(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> CompleteDuring(
        Guid orderId,
        IReadOnlyList<ForemanDuringObjectSnapshotDto> objects,
        ForemanCroGasSnapshotDto? croGas,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> SaveDuringCroGas(
        Guid orderId,
        ForemanCroGasSnapshotDto croGas,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> ClearDuringCroGas(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> AddAdditionalNote(
        Guid orderId,
        string body,
        string mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DecideBefore(
        Guid orderId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DecideAfter(
        Guid orderId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct);
}

public sealed record ForemanPhotoTagDto(
    string Kind,
    string Value);

public sealed record ForemanCroGasSnapshotDto(
    string Mode,
    string? QuantityKg,
    ForemanCroGasPhotoSnapshotDto? Nameplate = null,
    ForemanCroGasPhotoSnapshotDto? ScaleWithCylinder = null);

public sealed record ForemanCroGasPhotoSnapshotDto(
    string? ClientPhotoId,
    string? MediaId);
