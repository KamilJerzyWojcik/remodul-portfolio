namespace Remodul.Api.UnitTests;

public sealed class OrdersDocumentsArchitectureTests
{
    [Fact]
    public void Orders_documents_runtime_is_split_into_focused_work_documentation_and_technical_adapters()
    {
        var repoRoot = FindRepositoryRoot();
        var ordersPersistenceRoot = Path.Combine(
            repoRoot,
            "backend",
            "src",
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        Assert.False(File.Exists(Path.Combine(ordersPersistenceRoot, "EfOrdersDocumentsRuntimeAdapter.cs")));
        Assert.True(File.Exists(Path.Combine(ordersPersistenceRoot, "EfWorkDocumentationCommandPort.cs")));
        Assert.True(File.Exists(Path.Combine(ordersPersistenceRoot, "EfWorkDocumentationQueryPort.cs")));
        Assert.True(File.Exists(Path.Combine(ordersPersistenceRoot, "EfTechnicalDocumentsCommandPort.cs")));
        Assert.True(File.Exists(Path.Combine(ordersPersistenceRoot, "EfTechnicalDocumentsQueryPort.cs")));
        Assert.True(File.Exists(Path.Combine(ordersPersistenceRoot, "WorkDocumentationRealtimeCommandPortDecorator.cs")));
    }

    [Fact]
    public void Work_documentation_ef_handlers_do_not_own_business_decisions()
    {
        var repoRoot = FindRepositoryRoot();
        var commandsRoot = Path.Combine(
            repoRoot,
            "backend",
            "src",
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "Commands");
        var handlerNames = new[]
        {
            "OrdersGenerateWorkDocumentationPdfCommandHandlerEf.cs",
            "OrdersApproveWorkDocumentationCommandHandlerEf.cs",
            "OrdersConfirmCoordinatorCroGasCommandHandlerEf.cs",
        };
        var forbiddenPatterns = new[]
        {
            "actor.Role !=",
            "order.FormStage is not",
            "IsPendingReview(",
            "IsApproved(",
            "IsRevisionRequested(",
            "GeneratedPdfIsCurrent",
            "ApprovalIsValid",
            "VALIDATION_WORK_DOCUMENTATION_REGENERATION_REQUIRED",
            "VALIDATION_WORK_DOCUMENTATION_DRAFT_NOT_ALLOWED",
        };

        var violations = new List<string>();
        foreach (var handlerName in handlerNames)
        {
            var source = File.ReadAllText(Path.Combine(commandsRoot, handlerName));
            foreach (var forbiddenPattern in forbiddenPatterns)
            {
                if (source.Contains(forbiddenPattern, StringComparison.Ordinal))
                    violations.Add($"{handlerName}: {forbiddenPattern}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Infrastructure handlers still own WorkDocumentation decisions:{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Legacy_signed_work_documentation_ef_handlers_are_removed()
    {
        var repoRoot = FindRepositoryRoot();
        var commandsRoot = Path.Combine(
            repoRoot,
            "backend",
            "src",
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "Commands");
        var legacyHandlerNames = new[]
        {
            "OrdersUploadSignedWorkDocumentationCommandHandlerEf.cs",
            "OrdersApproveSignedWorkDocumentationCommandHandlerEf.cs",
            "OrdersRequestSignedWorkDocumentationRevisionCommandHandlerEf.cs",
        };

        var remaining = legacyHandlerNames
            .Where(handlerName => File.Exists(Path.Combine(commandsRoot, handlerName)))
            .ToList();

        Assert.True(
            remaining.Count == 0,
            $"Legacy signed WorkDocumentation EF handlers must stay removed:{Environment.NewLine}{string.Join(Environment.NewLine, remaining)}");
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
