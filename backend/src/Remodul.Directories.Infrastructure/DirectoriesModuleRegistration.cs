using Microsoft.Extensions.DependencyInjection;
using Remodul.Directories.Application.Contractor;
using Remodul.Directories.Application.Ports;
using Remodul.Directories.Application.TestSupport;
using Remodul.Directories.Infrastructure.TestSupport;

namespace Remodul.Directories.Infrastructure;

public static class DirectoriesModuleRegistration
{
    public static IServiceCollection AddDirectoriesModule(this IServiceCollection services)
    {
        services.AddScoped<IForemanRepository, EfForemanRepository>();
        services.AddScoped<IForemanBookingRepository, EfForemanBookingRepository>();
        services.AddScoped<IDirectoriesCapacityReadPort, EfDirectoriesCapacityReadPort>();

        services.AddScoped<CreateForeman>();
        services.AddScoped<ListForemen>();
        services.AddScoped<GetForemenAvailability>();

        return services;
    }

    public static IServiceCollection AddDirectoriesTestSupport(this IServiceCollection services)
    {
        services.AddScoped<IDirectoriesTestSeedPort, DirectoriesTestSeedPort>();
        return services;
    }
}
