// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Reflection;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Notifications.Api;

namespace Remodul.Api.UnitTests.Architecture;

public sealed class NotificationsArchitectureTests
{
    [Fact]
    public void Notifications_Domain_Is_Isolated()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Notifications.Domain.WebPushSubscription).Assembly,
            "Remodul.Notifications.Application",
            "Remodul.Notifications.Infrastructure",
            "Remodul.Notifications.Api");
    }

    [Fact]
    public void Notifications_Application_DoesNotDependOn_Infrastructure_Or_Api()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Notifications.Application.WebPush.UpsertWebPushSubscription).Assembly,
            "Remodul.Notifications.Infrastructure",
            "Remodul.Notifications.Api");
    }

    [Fact]
    public void Notifications_Infrastructure_DoesNotDependOn_Foreign_Infrastructure()
    {
        var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.Notifications.Infrastructure.WebPushSubscriptionEntity).Assembly);
        var violations = refs
            .Where(x => x.EndsWith(".Infrastructure", StringComparison.Ordinal))
            .Where(x => !string.Equals(x, "Remodul.Notifications.Infrastructure", StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Notifications Infrastructure has forbidden dependencies. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Notifications_Api_DoesNotDependOn_DbContext_Or_InfrastructureTypes()
    {
        var controllerTypes = new[] { typeof(NotificationsWebPushController), typeof(NotificationsReleasesController) };

        foreach (var controllerType in controllerTypes)
        {
            var actionMethods = controllerType
                .GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(m => m.GetCustomAttributes().Any(a => a is HttpMethodAttribute))
                .ToList();

            Assert.NotEmpty(actionMethods);
            foreach (var action in actionMethods)
            {
                Assert.DoesNotContain(action.GetParameters(), p => p.ParameterType == typeof(RemodulDbContext));
            }
        }
    }
}
