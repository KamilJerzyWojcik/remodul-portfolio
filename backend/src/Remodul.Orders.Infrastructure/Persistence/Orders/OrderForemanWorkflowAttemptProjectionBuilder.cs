using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderForemanWorkflowAttemptProjectionBuilder(IOrderForemanHistoryStore foremanHistoryStore)
{
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;
    private static readonly string BeforeMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before);
    private static readonly string AfterMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.After);

    internal async Task<List<OrderForemanBeforeAttemptResponse>> BuildBeforeAttempts(Guid orderId, CancellationToken ct)
        => (await BeforeAttemptHistoryBuilder.Build(_foremanHistoryStore, orderId, ct))
            .Select(item => new OrderForemanBeforeAttemptResponse(
                AttemptNumber: item.AttemptNumber,
                Status: item.Status,
                SubmittedAt: item.SubmittedAt.ToString("O"),
                DecidedAt: item.DecidedAt?.ToString("O"),
                DecidedByRole: item.DecidedByRole,
                DecisionNote: item.DecisionNote,
                Photos: item.Photos
                    .OrderBy(photo => photo.CompletedAt)
                    .ThenBy(photo => photo.MediaId, StringComparer.Ordinal)
                    .Select(photo => new OrderForemanWorkflowStepPhotoResponse(
                        MediaId: photo.MediaId,
                        Context: BeforeMediaContext,
                        ClientMediaId: photo.ClientMediaId,
                        TagKind: photo.TagKind,
                        TagValue: photo.TagValue,
                        AdditionalTags: photo.AdditionalTags
                            .Select(tag => new OrderForemanWorkflowPhotoTagResponse(tag.Kind, tag.Value))
                            .ToList(),
                        StoredPath: photo.StoredPath,
                        PreviewUrl: photo.PreviewUrl,
                        ContentType: photo.ContentType,
                        Size: photo.Size,
                        CompletedAt: photo.CompletedAt.ToString("O")))
                    .ToList()))
            .ToList();

    internal async Task<List<OrderForemanAfterAttemptResponse>> BuildAfterAttempts(Guid orderId, CancellationToken ct)
        => (await AfterAttemptHistoryBuilder.Build(_foremanHistoryStore, orderId, ct))
            .Select(item => new OrderForemanAfterAttemptResponse(
                AttemptNumber: item.AttemptNumber,
                Status: item.Status,
                SubmittedAt: item.SubmittedAt.ToString("O"),
                DecidedAt: item.DecidedAt?.ToString("O"),
                DecidedByRole: item.DecidedByRole,
                DecisionNote: item.DecisionNote,
                Photos: item.Photos
                    .OrderBy(photo => photo.CompletedAt)
                    .ThenBy(photo => photo.MediaId, StringComparer.Ordinal)
                    .Select(photo => new OrderForemanWorkflowStepPhotoResponse(
                        MediaId: photo.MediaId,
                        Context: AfterMediaContext,
                        ClientMediaId: photo.ClientMediaId,
                        TagKind: photo.TagKind,
                        TagValue: photo.TagValue,
                        AdditionalTags: photo.AdditionalTags
                            .Select(tag => new OrderForemanWorkflowPhotoTagResponse(tag.Kind, tag.Value))
                            .ToList(),
                        StoredPath: photo.StoredPath,
                        PreviewUrl: photo.PreviewUrl,
                        ContentType: photo.ContentType,
                        Size: photo.Size,
                        CompletedAt: photo.CompletedAt.ToString("O")))
                    .ToList()))
            .ToList();
}
