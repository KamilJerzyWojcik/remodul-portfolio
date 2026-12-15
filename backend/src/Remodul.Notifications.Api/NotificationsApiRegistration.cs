using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace Remodul.Notifications.Api;

public static class NotificationsApiRegistration
{
    public static IMvcBuilder AddNotificationsApi(this IMvcBuilder mvcBuilder)
    {
        mvcBuilder.AddApplicationPart(typeof(NotificationsApiRegistration).Assembly);
        return mvcBuilder;
    }

    public static IServiceCollection AddNotificationsApi(this IServiceCollection services)
    {
        services.AddControllers().AddNotificationsApi();
        return services;
    }
}
