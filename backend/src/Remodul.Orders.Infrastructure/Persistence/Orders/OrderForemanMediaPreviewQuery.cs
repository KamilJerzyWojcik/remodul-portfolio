using Microsoft.AspNetCore.Http;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.ForemanWorkflow;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderForemanMediaPreviewQuery(
    ForemanMediaPreviewUseCase previewUseCase)
{
    public async Task<OrdersUseCaseResult> Download(
        OrderV2OrderEntity order,
        string mediaId,
        CancellationToken ct)
    {
        var download = await previewUseCase.Download(order.Id, mediaId, ct);
        if (download is null)
            return NotFound("FOREMAN_MEDIA_NOT_FOUND");

        return new OrdersUseCaseResult.Success(Results.File(download.Content, download.ContentType));
    }

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status404NotFound));
}
