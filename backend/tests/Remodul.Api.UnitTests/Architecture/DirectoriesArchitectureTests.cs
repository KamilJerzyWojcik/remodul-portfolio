// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Reflection;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Directories.Api;

namespace Remodul.Api.UnitTests.Architecture;

public sealed class DirectoriesArchitectureTests
{
    [Fact]
    public void Directories_Domain_Is_Isolated()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Directories.Domain.Foreman).Assembly,
            "Remodul.Directories.Application",
            "Remodul.Directories.Infrastructure",
            "Remodul.Directories.Api");
    }

    [Fact]
    public void Directories_Application_DoesNotDependOn_Infrastructure_Or_Api()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Directories.Application.Contractor.CreateForeman).Assembly,
            "Remodul.Directories.Infrastructure",
            "Remodul.Directories.Api");
    }

    [Fact]
    public void Directories_Infrastructure_DoesNotDependOn_Foreign_Infrastructure()
    {
        var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.Directories.Infrastructure.EfForemanRepository).Assembly);
        var violations = refs
            .Where(x => x.EndsWith(".Infrastructure", StringComparison.Ordinal))
            .Where(x => !string.Equals(x, "Remodul.Directories.Infrastructure", StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Directories Infrastructure has forbidden dependencies. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Directories_Api_DoesNotDependOn_DbContext_Or_InfrastructureTypes()
    {
        var controllerTypes = new[] { typeof(ContractorForemenController) };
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
