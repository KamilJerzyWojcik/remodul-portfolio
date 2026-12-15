using MediatR;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Api;
using Remodul.Orders.Api.Contracts.OrdersV2;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

public sealed partial class OrdersV2ForemanWorkflowController
{
    [HttpDelete("orders/{orderId:guid}/foreman-workflow/during/objects/{objectId}")]
    public async Task<IResult> DeleteForemanDuringObject(
        Guid orderId,
        string objectId,
        DeleteForemanDuringObjectRequest? request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanDuringObjectDeleteRequest(objectId, request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new DeleteForemanDuringObjectCommand(
                orderId,
                objectId,
                NormalizeOptional(request?.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }
}
