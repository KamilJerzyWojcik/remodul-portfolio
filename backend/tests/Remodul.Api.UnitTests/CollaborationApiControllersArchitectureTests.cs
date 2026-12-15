using System.Reflection;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Collaboration.Api;

namespace Remodul.Api.UnitTests;

public sealed class CollaborationApiControllersArchitectureTests
{
    [Fact]
    public void Collaboration_api_controllers_do_not_inject_DbContext_into_actions()
    {
        var controllerTypes = new[]
        {
            typeof(AdminPartnershipsController),
            typeof(ClientPartnershipsController),
            typeof(ContractorPartnershipsController),
            typeof(ContractsController),
            typeof(DashboardController),
        };

        foreach (var controllerType in controllerTypes)
        {
            var actionMethods = controllerType
                .GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(m => m.GetCustomAttributes().Any(a => a is HttpMethodAttribute))
                .ToList();

            Assert.NotEmpty(actionMethods);

            foreach (var action in actionMethods)
            {
                Assert.DoesNotContain(
                    action.GetParameters(),
                    parameter => parameter.ParameterType == typeof(RemodulDbContext));
            }
        }
    }
}
