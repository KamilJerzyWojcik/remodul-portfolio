using Microsoft.Extensions.DependencyInjection;
using Remodul.Collaboration.Application.TestSupport;
using Remodul.Collaboration.Infrastructure.TestSupport;
using Remodul.Collaboration.Application.Admin;
using Remodul.Collaboration.Application.Contracts;
using Remodul.Collaboration.Application.Dashboard;
using Remodul.Collaboration.Application.Partnerships;
using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.Infrastructure;

public static class CollaborationModuleRegistration
{
    public static IServiceCollection AddCollaborationModule(this IServiceCollection services)
    {
        services.AddScoped<IPartnershipRepository, EfPartnershipRepository>();
        services.AddScoped<IContractRepository, EfContractRepository>();
        services.AddScoped<IContractHistoryRepository, EfContractHistoryRepository>();
        services.AddScoped<IDashboardEventRepository, EfDashboardEventRepository>();
        services.AddScoped<ICapacityQuery, EfCapacityQuery>();
        services.AddScoped<IPartnershipReadRepository, EfPartnershipReadRepository>();
        services.AddScoped<IOrdersPartnershipReadPort, EfOrdersPartnershipReadPort>();

        services.AddScoped<CreatePartnership>();
        services.AddScoped<ArchivePartnership>();
        services.AddScoped<RestorePartnership>();
        services.AddScoped<ListPartnerships>();
        services.AddScoped<ListAdminPartnerships>();
        services.AddScoped<ListClientPartnerships>();
        services.AddScoped<ListContractorPartnerships>();

        services.AddScoped<CreateDemolitionContract>();
        services.AddScoped<SendContractDraft>();
        services.AddScoped<AcceptContract>();
        services.AddScoped<RequestContractRenegotiation>();
        services.AddScoped<RejectContractRenegotiation>();
        services.AddScoped<CloseContract>();
        services.AddScoped<GetContract>();
        services.AddScoped<GetContractHistory>();

        services.AddScoped<GetDashboardEvents>();

        return services;
    }

    public static IServiceCollection AddCollaborationTestSupport(this IServiceCollection services)
    {
        services.AddScoped<ICollaborationTestSeedPort, CollaborationTestSeedPort>();
        return services;
    }
}
