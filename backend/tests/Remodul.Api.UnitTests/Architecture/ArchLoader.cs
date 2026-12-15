// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using ArchUnitNET.Domain;
using ArchUnitNET.Loader;
using Remodul.Collaboration.Domain;
using Remodul.Directories.Domain;
using Remodul.Iam.Domain;
using Remodul.Notifications.Domain;
using Remodul.Orders.Domain.Calendar;
using Remodul.SharedKernel;

namespace Remodul.Api.UnitTests.Architecture;

internal static class ArchLoader
{
    internal static readonly ArchUnitNET.Domain.Architecture Instance = new ArchUnitNET.Loader.ArchLoader()
        .LoadAssemblies(
            typeof(Class1).Assembly,
            typeof(Account).Assembly,
            typeof(Remodul.Iam.Application.Auth.Login).Assembly,
            typeof(Remodul.Iam.Infrastructure.EfAccountRepository).Assembly,
            typeof(Remodul.Iam.Api.AuthController).Assembly,
            typeof(Partnership).Assembly,
            typeof(Remodul.Collaboration.Application.Admin.CreatePartnership).Assembly,
            typeof(Remodul.Collaboration.Infrastructure.EfPartnershipRepository).Assembly,
            typeof(Remodul.Collaboration.Api.ContractsController).Assembly,
            typeof(Foreman).Assembly,
            typeof(Remodul.Directories.Application.Contractor.CreateForeman).Assembly,
            typeof(Remodul.Directories.Infrastructure.EfForemanRepository).Assembly,
            typeof(Remodul.Directories.Api.ContractorForemenController).Assembly,
            typeof(WebPushSubscription).Assembly,
            typeof(Remodul.Notifications.Application.WebPush.UpsertWebPushSubscription).Assembly,
            typeof(Remodul.Notifications.Infrastructure.WebPushSubscriptionEntity).Assembly,
            typeof(Remodul.Notifications.Api.NotificationsWebPushController).Assembly,
            typeof(OrdersCalendarRules).Assembly,
            typeof(Remodul.Orders.Application.UseCases.OrdersCore.CreateOrderCommand).Assembly,
            typeof(Remodul.Orders.Infrastructure.Persistence.EfOrderCommandStore).Assembly,
            typeof(Remodul.Orders.Api.OrdersApiRegistration).Assembly,
            typeof(Program).Assembly)
        .Build();
}

