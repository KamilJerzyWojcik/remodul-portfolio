using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.ExecutorCompanies;

public sealed record ListExecutorCompaniesQuery(OrdersV2ActorContext? Actor) : IRequest<ListExecutorCompaniesResult>;

public sealed record ListExecutorCompaniesResult(
    IReadOnlyList<ExecutorCompanyListItem> Companies,
    bool IsForbidden,
    string? Role);

public sealed record ExecutorCompanyListItem(Guid AccountId, string CompanyName);

public sealed class ListExecutorCompaniesQueryHandler(IExecutorCompanyReadRepository repository)
    : IRequestHandler<ListExecutorCompaniesQuery, ListExecutorCompaniesResult>
{
    public async Task<ListExecutorCompaniesResult> Handle(ListExecutorCompaniesQuery request, CancellationToken cancellationToken)
    {
        if (request.Actor is null || request.Actor.OrdersRole != "Specjalista")
        {
            return new ListExecutorCompaniesResult([], true, request.Actor?.OrdersRole ?? "Unknown");
        }

        var companies = await repository.ListActiveForClientTenant(request.Actor.TenantAccountId, cancellationToken);
        var items = companies
            .Select(x => new ExecutorCompanyListItem(x.AccountId, x.CompanyName))
            .ToList();

        return new ListExecutorCompaniesResult(items, false, request.Actor.OrdersRole);
    }
}
