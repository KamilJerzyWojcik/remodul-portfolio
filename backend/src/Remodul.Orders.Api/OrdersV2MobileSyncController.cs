using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Api;
using Remodul.Orders.Api.Contracts.OrdersV2;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2")]
public sealed class OrdersV2MobileSyncController(
    ISender sender,
    OrdersActorContextResolver actorContextResolver) : ControllerBase
{
    [HttpPost("mobile-sync/batch")]
    public async Task<IResult> SubmitMobileSyncBatch(MobileSyncBatchRequest request, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateMobileSyncBatchRequest(request);
        if (validationError is not null)
            return validationError;

        var mutations = (request.Mutations ?? [])
            .Select(mutation => new MobileSyncBatchMutation(
                mutation.MutationId,
                mutation.OrderId,
                mutation.Type,
                mutation.DeviceId,
                mutation.CreatedAt,
                mutation.Payload,
                mutation.BaseVersion))
            .ToList();

        var result = await sender.Send(new SubmitMobileSyncBatchCommand(mutations, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();
}
