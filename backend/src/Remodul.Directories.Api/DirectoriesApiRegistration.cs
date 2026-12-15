using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace Remodul.Directories.Api;

public static class DirectoriesApiRegistration
{
    public static IMvcBuilder AddDirectoriesApi(this IMvcBuilder mvcBuilder)
    {
        mvcBuilder.AddApplicationPart(typeof(DirectoriesApiRegistration).Assembly);
        return mvcBuilder;
    }

    public static IServiceCollection AddDirectoriesApi(this IServiceCollection services)
    {
        services.AddControllers().AddDirectoriesApi();
        return services;
    }
}
