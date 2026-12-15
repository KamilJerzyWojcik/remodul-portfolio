using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Api;

public static class OrdersApiRegistration
{
    public static IMvcBuilder AddOrdersApi(this IMvcBuilder mvcBuilder)
    {
        mvcBuilder.Services.AddScoped<OrdersActorContextResolver>();
        mvcBuilder.AddApplicationPart(typeof(OrdersApiRegistration).Assembly);
        return mvcBuilder;
    }

    public static IServiceCollection AddOrdersApi(this IServiceCollection services)
    {
        services.AddControllers().AddOrdersApi();
        return services;
    }

    public static IServiceCollection AddOrdersRealtimeApi(this IServiceCollection services)
    {
        services.AddScoped<IOrdersRealtimeLocalFanOut, SignalROrdersRealtimeLocalFanOut>();
        services.AddScoped<OrdersRealtimeEventDrainer>();
        services.AddScoped<IOrdersRealtimePublisher, SignalROrdersRealtimePublisher>();
        services.AddSingleton<OrdersRealtimeDispatchSignal>();
        services.AddSingleton<IOrdersRealtimeDispatchSignal>(sp => sp.GetRequiredService<OrdersRealtimeDispatchSignal>());
        services.AddHostedService<OrdersRealtimeDispatcher>();
        return services;
    }
}
