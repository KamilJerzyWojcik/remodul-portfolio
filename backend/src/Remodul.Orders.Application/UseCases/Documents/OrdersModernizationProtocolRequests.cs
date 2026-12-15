using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.Documents;

// MediatR bridge for the modernization protocol commands. Each handler
// delegates to IModernizationProtocolCommandPort so transport
// (controller) stays decoupled from persistence (EF handler).
public sealed class GenerateModernizationProtocolPdfCommandHandler(
    IModernizationProtocolCommandPort repository)
    : IRequestHandler<GenerateModernizationProtocolPdfCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(GenerateModernizationProtocolPdfCommand request, CancellationToken cancellationToken)
        => repository.GenerateModernizationProtocolPdf(request.OrderId, request.Actor, cancellationToken);
}

public sealed record UploadSignedModernizationProtocolCommand(
    Guid OrderId,
    OrdersDocumentUpload Upload,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class UploadSignedModernizationProtocolCommandHandler(
    IModernizationProtocolCommandPort repository)
    : IRequestHandler<UploadSignedModernizationProtocolCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(UploadSignedModernizationProtocolCommand request, CancellationToken cancellationToken)
        => repository.UploadSignedModernizationProtocol(request.OrderId, request.Upload, request.Actor, cancellationToken);
}

public sealed record ApproveSignedModernizationProtocolCommand(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class ApproveSignedModernizationProtocolCommandHandler(
    IModernizationProtocolCommandPort repository)
    : IRequestHandler<ApproveSignedModernizationProtocolCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(ApproveSignedModernizationProtocolCommand request, CancellationToken cancellationToken)
        => repository.ApproveSignedModernizationProtocol(request.OrderId, request.Actor, cancellationToken);
}

// Slice 3b — coordinator sends the signed submission back to the partner
// with a mandatory comment explaining what to correct.
public sealed record RequestModernizationProtocolRevisionCommand(
    Guid OrderId,
    string CoordinatorComment,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class RequestModernizationProtocolRevisionCommandHandler(
    IModernizationProtocolCommandPort repository)
    : IRequestHandler<RequestModernizationProtocolRevisionCommand, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(RequestModernizationProtocolRevisionCommand request, CancellationToken cancellationToken)
        => repository.RequestModernizationProtocolRevision(request.OrderId, request.CoordinatorComment, request.Actor, cancellationToken);
}

public sealed record DownloadGeneratedModernizationProtocolPdfQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DownloadGeneratedModernizationProtocolPdfQueryHandler(
    IModernizationProtocolCommandPort repository)
    : IRequestHandler<DownloadGeneratedModernizationProtocolPdfQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadGeneratedModernizationProtocolPdfQuery request, CancellationToken cancellationToken)
        => repository.DownloadGeneratedModernizationProtocolPdf(request.OrderId, request.Actor, cancellationToken);
}

public sealed record DownloadSignedModernizationProtocolPdfQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DownloadSignedModernizationProtocolPdfQueryHandler(
    IModernizationProtocolCommandPort repository)
    : IRequestHandler<DownloadSignedModernizationProtocolPdfQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadSignedModernizationProtocolPdfQuery request, CancellationToken cancellationToken)
        => repository.DownloadSignedModernizationProtocolPdf(request.OrderId, request.Actor, cancellationToken);
}

public sealed record DownloadSignedModernizationProtocolPackageQuery(
    Guid OrderId,
    OrdersActorContext Actor) : IRequest<OrdersUseCaseResult>;

public sealed class DownloadSignedModernizationProtocolPackageQueryHandler(
    IModernizationProtocolCommandPort repository)
    : IRequestHandler<DownloadSignedModernizationProtocolPackageQuery, OrdersUseCaseResult>
{
    public Task<OrdersUseCaseResult> Handle(DownloadSignedModernizationProtocolPackageQuery request, CancellationToken cancellationToken)
        => repository.DownloadSignedModernizationProtocolPackage(request.OrderId, request.Actor, cancellationToken);
}
