using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace Remodul.Iam.Api;

public static class IamApiRegistration
{
    public static IMvcBuilder AddIamApi(this IMvcBuilder mvcBuilder)
    {
        mvcBuilder.AddApplicationPart(typeof(IamApiRegistration).Assembly);
        return mvcBuilder;
    }

    public static IServiceCollection AddIamApi(this IServiceCollection services)
    {
        services.AddControllers().AddIamApi();
        return services;
    }
}
