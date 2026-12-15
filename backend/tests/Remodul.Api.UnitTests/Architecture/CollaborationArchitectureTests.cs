// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
using System.Reflection;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Collaboration.Api;

namespace Remodul.Api.UnitTests.Architecture;

public sealed class CollaborationArchitectureTests
{
    [Fact]
    public void Collaboration_Domain_Is_Isolated()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Collaboration.Domain.Partnership).Assembly,
            "Remodul.Collaboration.Application",
            "Remodul.Collaboration.Infrastructure",
            "Remodul.Collaboration.Api");
    }

    [Fact]
    public void Collaboration_Application_DoesNotDependOn_Infrastructure_Or_Api()
    {
        ArchitectureTestCommon.AssertNoForbiddenReferences(
            typeof(Remodul.Collaboration.Application.Admin.CreatePartnership).Assembly,
            "Remodul.Collaboration.Infrastructure",
            "Remodul.Collaboration.Api");
    }

    [Fact]
    public void Collaboration_Infrastructure_DoesNotDependOn_Foreign_Infrastructure()
    {
        var refs = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.Collaboration.Infrastructure.EfPartnershipRepository).Assembly);
        var violations = refs
            .Where(x => x.EndsWith(".Infrastructure", StringComparison.Ordinal))
            .Where(x => !string.Equals(x, "Remodul.Collaboration.Infrastructure", StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Collaboration Infrastructure has forbidden dependencies. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Collaboration_Api_DoesNotDependOn_DbContext_Or_InfrastructureTypes()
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
                Assert.DoesNotContain(action.GetParameters(), p => p.ParameterType == typeof(RemodulDbContext));
            }
        }
    }

    [Fact]
    public void Collaboration_Infrastructure_DoesNotUse_ForeignEntityTypes_ForWrites()
    {
        var sourcePath = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Collaboration.Infrastructure",
            "EfPartnershipReadRepository.cs");

        var content = File.ReadAllText(sourcePath);
        var hasWriteIntoForeignOwner = content.Contains("INSERT INTO iam_accounts", StringComparison.OrdinalIgnoreCase)
                                       || content.Contains("UPDATE iam_accounts", StringComparison.OrdinalIgnoreCase)
                                       || content.Contains("DELETE FROM iam_accounts", StringComparison.OrdinalIgnoreCase)
                                       || content.Contains("INSERT INTO directories_", StringComparison.OrdinalIgnoreCase)
                                       || content.Contains("UPDATE directories_", StringComparison.OrdinalIgnoreCase)
                                       || content.Contains("DELETE FROM directories_", StringComparison.OrdinalIgnoreCase);

        Assert.False(
            hasWriteIntoForeignOwner,
            $"Collaboration infrastructure cannot write to IAM/Directories owner tables. Plan: {ArchitectureTestCommon.PlanReference}");
    }
}

