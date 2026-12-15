// Source-of-truth plan reference:
// tasks/plan_dodania_testow_architektonicznych_archunitnet_2026-03-01.md
namespace Remodul.Api.UnitTests.Architecture;

public sealed class SharedKernelArchitectureTests
{
    [Fact]
    public void SharedKernel_DoesNotDependOn_AnyBusinessModule()
    {
        var references = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.SharedKernel.Class1).Assembly);
        var violations = references
            .Where(x => x.StartsWith("Remodul.Iam.", StringComparison.Ordinal)
                        || x.StartsWith("Remodul.Collaboration.", StringComparison.Ordinal)
                        || x.StartsWith("Remodul.Directories.", StringComparison.Ordinal)
                        || x.StartsWith("Remodul.Notifications.", StringComparison.Ordinal)
                        || x.StartsWith("Remodul.Orders.", StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"SharedKernel cannot depend on business modules. Plan: {ArchitectureTestCommon.PlanReference}" +
            $"{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void BusinessModules_MayDependOn_SharedKernel_ButNotViceVersa()
    {
        var sharedRefs = ArchitectureTestCommon.GetRemodulAssemblyReferences(typeof(Remodul.SharedKernel.Class1).Assembly);
        Assert.DoesNotContain(sharedRefs, x => x.StartsWith("Remodul.", StringComparison.Ordinal) && !string.Equals(x, "Remodul.SharedKernel", StringComparison.Ordinal));
    }
}
