using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Remodul.Notifications.Application.Orders;
using Remodul.Notifications.Application.Ports;
using Remodul.Notifications.Application.Releases;
using Remodul.Notifications.Application.WebPush;

namespace Remodul.Notifications.Infrastructure;

public static class NotificationsModuleRegistration
{
    public static IServiceCollection AddNotificationsModule(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        services.AddOptions<NotificationsWebPushOptions>()
            .Bind(configuration.GetSection("Notifications:WebPush"))
            .Validate(
                options => !options.IsConfigured || options.AllowedEndpointHosts.Any(x => !string.IsNullOrWhiteSpace(x)),
                "Notifications:WebPush:AllowedEndpointHosts must be configured when Web Push credentials are configured.")
            .ValidateOnStart();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<NotificationsWebPushOptions>>().Value);
        services.AddSingleton<IWebPushPublicKeyProvider, WebPushPublicKeyProvider>();
        services.AddSingleton<IWebPushEndpointPolicy, WebPushEndpointPolicy>();
        services.AddScoped<IWebPushSubscriptionRepository, EfWebPushSubscriptionRepository>();
        services.AddScoped<IReleasePublicationRepository, EfReleasePublicationRepository>();
        services.AddHttpClient("notifications-web-push", client =>
            {
                client.Timeout = TimeSpan.FromSeconds(10);
            })
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
            {
                AllowAutoRedirect = false,
            });

        if (environment.IsEnvironment("Test") || environment.IsEnvironment("E2E"))
        {
            services.AddSingleton<IWebPushDnsResolver, TestWebPushDnsResolver>();
            services.AddSingleton<InMemoryWebPushDeliveryClient>();
            services.AddSingleton<IWebPushDeliveryClient>(sp => sp.GetRequiredService<InMemoryWebPushDeliveryClient>());
        }
        else
        {
            services.AddSingleton<IWebPushDnsResolver, SystemWebPushDnsResolver>();
            services.AddSingleton<IWebPushDeliveryClient, LibNetWebPushDeliveryClient>();
        }

        services.AddScoped<UpsertWebPushSubscription>();
        services.AddScoped<DeleteWebPushSubscription>();
        services.AddScoped<ClaimWebPushSubscription>();
        services.AddScoped<GetWebPushPublicKey>();
        services.AddScoped<PublishReleaseNotification>();
        services.Configure<DispatchReleaseNotificationOptions>(options =>
        {
            var webPushOptions = configuration.GetSection("Notifications:WebPush").Get<NotificationsWebPushOptions>()
                ?? new NotificationsWebPushOptions();
            options.BatchSize = webPushOptions.DispatchBatchSize;
            options.SubscriptionFreshnessDays = webPushOptions.SubscriptionFreshnessDays;
        });
        services.AddScoped<DispatchReleaseNotification>();
        services.AddScoped<IOrderActionRequiredPushDispatcher, OrderActionRequiredPushDispatcher>();
        services.AddScoped<ICoordinatorOrderAlertDispatcher, CoordinatorOrderAlertDispatcher>();
        services.AddScoped<GetReleaseNotificationStatus>();

        return services;
    }
}
