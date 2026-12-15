using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace Remodul.Collaboration.Api;

public static class CollaborationApiRegistration
{
    public static IMvcBuilder AddCollaborationApi(this IMvcBuilder mvcBuilder)
    {
        mvcBuilder.AddApplicationPart(typeof(CollaborationApiRegistration).Assembly);
        return mvcBuilder;
    }

    public static IServiceCollection AddCollaborationApi(this IServiceCollection services)
    {
        services.AddControllers().AddCollaborationApi();
        return services;
    }
}
