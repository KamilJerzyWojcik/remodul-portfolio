// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Reflection;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Iam.Api;

namespace Remodul.Api.UnitTests.Architecture;

public sealed class IamArchitectureTests
{
    [Fact]
    public void Iam_Domain_Is_Isolated()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Iam.Domain.Account).Assembly,
            "Remodul.Iam.Application",
            "Remodul.Iam.Infrastructure",
            "Remodul.Iam.Api");
    }

    [Fact]
    public void Iam_Application_DoesNotDependOn_Infrastructure_Or_Api()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Iam.Application.Auth.Login).Assembly,
            "Remodul.Iam.Infrastructure",
            "Remodul.Iam.Api");
    }

    [Fact]
    public void Iam_Infrastructure_DoesNotDependOn_Foreign_Infrastructure()
    {
        var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.Iam.Infrastructure.EfAccountRepository).Assembly);
        var violations = refs
            .Where(x => x.EndsWith(".Infrastructure", StringComparison.Ordinal))
            .Where(x => !string.Equals(x, "Remodul.Iam.Infrastructure", StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"IAM Infrastructure has forbidden dependencies. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Iam_Api_DoesNotDependOn_DbContext_Or_InfrastructureTypes()
    {
        var controllerTypes = new[] { typeof(AuthController), typeof(AdminAccountsController) };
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

    [Fact]
    public void Iam_Infrastructure_Has_No_ForeignDeps_Outside_Whitelist()
    {
        var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.Iam.Infrastructure.EfAccountRepository).Assembly);
        var foreign = refs
            .Where(x => !x.StartsWith("Remodul.Iam.", StringComparison.Ordinal))
            .Where(x => !string.Equals(x, "Remodul.SharedKernel", StringComparison.Ordinal))
            .ToList();

        var allowed = ArchitectureTestCommon.GetAllowedForeignDeps("Remodul.Iam.Infrastructure");

        var violations = foreign.Where(x => !allowed.Contains(x)).ToList();

        Assert.True(
            violations.Count == 0,
            $"IAM Infrastructure has non-whitelisted foreign deps. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }
}
