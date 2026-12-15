namespace Remodul.Api.UnitTests;

public sealed class OrderForemanWorkflowContractConstantsTests
{
    [Fact]
    public void Coordinator_workflow_wire_contract_and_policy_do_not_live_in_infrastructure()
    {
        var repoRoot = FindRepositoryRoot();
        var ordersPersistenceRoot = Path.Combine(
            repoRoot,
            "backend",
            "src",
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");
        var ordersApplicationWorkflowRoot = Path.Combine(
            repoRoot,
            "backend",
            "src",
            "Remodul.Orders.Application",
            "Workflow");
        var ordersDomainWorkflowRoot = Path.Combine(
            repoRoot,
            "backend",
            "src",
            "Remodul.Orders.Domain",
            "Workflow");
        var wireContractFile = Path.Combine(ordersApplicationWorkflowRoot, "OrderForemanWorkflowWireContract.cs");
        var progressPolicyFile = Path.Combine(ordersApplicationWorkflowRoot, "OrderForemanWorkflowProgressPolicy.cs");
        var domainStateMachineFile = Path.Combine(ordersDomainWorkflowRoot, "OrderForemanWorkflowStateMachine.cs");
        var infrastructureContractFile = Path.Combine(ordersPersistenceRoot, "OrderForemanWorkflowContract.cs");
        var infrastructureStateMachineFile = Path.Combine(ordersPersistenceRoot, "OrderForemanWorkflowStateMachine.cs");

        Assert.True(File.Exists(wireContractFile), "Wire action/status constants should live in Orders.Application.");
        Assert.True(File.Exists(progressPolicyFile), "Coordinator workflow action policy should live in Orders.Application.");
        Assert.True(File.Exists(domainStateMachineFile), "Foreman workflow state machine should live in Orders.Domain.");
        Assert.False(File.Exists(infrastructureContractFile), "Infrastructure must not define workflow wire constants or policy.");
        Assert.False(File.Exists(infrastructureStateMachineFile), "Infrastructure must not define foreman workflow domain state transitions.");

        var literals = new[]
        {
            "confirm_before",
            "confirm_after",
            "reject_after",
            "OCZEKUJE_AKCEPTACJI_KOORDYNATORA",
        };
        var violations = Directory
            .EnumerateFiles(ordersPersistenceRoot, "*.cs", SearchOption.AllDirectories)
            .SelectMany(path =>
                File.ReadLines(path)
                    .Select((line, index) => new { Path = path, LineNumber = index + 1, Line = line })
                    .Where(entry => literals.Any(literal => entry.Line.Contains($"\"{literal}\"", StringComparison.Ordinal))))
            .Select(entry => $"{Path.GetFileName(entry.Path)}:{entry.LineNumber}:{entry.Line.Trim()}")
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Found raw workflow contract literals outside constants:{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");

        var policyViolations = Directory
            .EnumerateFiles(ordersPersistenceRoot, "*.cs", SearchOption.AllDirectories)
            .SelectMany(path =>
                File.ReadLines(path)
                    .Select((line, index) => new { Path = path, LineNumber = index + 1, Line = line })
                    .Where(entry => entry.Line.Contains("class OrderForemanWorkflowProgressActions", StringComparison.Ordinal)
                        || entry.Line.Contains("class OrderForemanWorkflowProgressPolicy", StringComparison.Ordinal)
                        || entry.Line.Contains("static List<string> BuildRootActions", StringComparison.Ordinal)
                        || entry.Line.Contains("static List<string> BuildStepActions", StringComparison.Ordinal)))
            .Select(entry => $"{Path.GetFileName(entry.Path)}:{entry.LineNumber}:{entry.Line.Trim()}")
            .ToList();

        Assert.True(
            policyViolations.Count == 0,
            $"Found workflow action policy builders in Infrastructure:{Environment.NewLine}{string.Join(Environment.NewLine, policyViolations)}");
    }

    private static string FindRepositoryRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null)
        {
            var backendSrc = Path.Combine(directory.FullName, "backend", "src");
            if (Directory.Exists(backendSrc))
                return directory.FullName;

            directory = directory.Parent;
        }

        throw new InvalidOperationException("Repository root not found.");
    }
}
