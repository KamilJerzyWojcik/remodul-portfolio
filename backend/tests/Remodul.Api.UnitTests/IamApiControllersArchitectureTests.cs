using System.Reflection;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Iam.Api;

namespace Remodul.Api.UnitTests;

public sealed class IamApiControllersArchitectureTests
{
    [Fact]
    public void Iam_api_controllers_do_not_inject_DbContext_into_actions()
    {
        var controllerTypes = new[]
        {
            typeof(AuthController),
            typeof(AdminAccountsController),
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
