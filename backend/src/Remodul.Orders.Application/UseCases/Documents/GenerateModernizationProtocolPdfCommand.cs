using MediatR;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.Documents;

public sealed record GenerateModernizationProtocolPdfCommand(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;
