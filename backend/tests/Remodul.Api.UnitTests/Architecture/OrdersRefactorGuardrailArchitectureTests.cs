namespace Remodul.Api.UnitTests.Architecture;

public sealed class OrdersRefactorGuardrailArchitectureTests
{
    [Fact]
    public void OrdersApplication_should_not_reference_ClaimsPrincipal_in_runtime_contracts()
    {
        var applicationRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Application");

        var files = Directory.EnumerateFiles(applicationRoot, "*.cs", SearchOption.AllDirectories)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (lines[i].Contains("ClaimsPrincipal", StringComparison.Ordinal))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Orders.Application must not use ClaimsPrincipal. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void OrdersCore_application_requests_do_not_use_ClaimsPrincipal()
    {
        var ordersCoreRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Application",
            "UseCases",
            "OrdersCore");

        var content = string.Join(
            Environment.NewLine,
            Directory.EnumerateFiles(ordersCoreRoot, "*.cs", SearchOption.TopDirectoryOnly)
                .Select(File.ReadAllText));

        Assert.DoesNotContain("ClaimsPrincipal", content, StringComparison.Ordinal);
    }

    [Fact]
    public void OrdersCore_application_request_files_stay_below_readability_threshold()
    {
        var ordersCoreRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Application",
            "UseCases",
            "OrdersCore");

        var violations = Directory.EnumerateFiles(ordersCoreRoot, "*.cs", SearchOption.TopDirectoryOnly)
            .Select(file => new
            {
                File = file,
                Lines = File.ReadAllLines(file).Length,
            })
            .Where(x => x.Lines > 500)
            .Select(x => $"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), x.File)}: {x.Lines} lines")
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"OrdersCore request files must stay <= 500 lines:{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void OrdersApplication_use_case_files_stay_below_readability_threshold()
    {
        var useCasesRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Application",
            "UseCases");

        var violations = Directory.EnumerateFiles(useCasesRoot, "*.cs", SearchOption.AllDirectories)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Select(file => new
            {
                File = file,
                Lines = File.ReadAllLines(file).Length,
            })
            .Where(x => x.Lines > 500)
            .Select(x => $"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), x.File)}: {x.Lines} lines")
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Orders Application use-case files must stay <= 500 lines:{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Orders_planning_calendar_infrastructure_files_stay_below_readability_threshold()
    {
        var ordersInfrastructureRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var planningFiles = new[]
            {
                "EfOrdersPlanningCalendarReadAdapter.cs",
                "PlanningCalendarScopeQueryBuilder.cs",
                "PlanningCalendarRowsReader.cs",
                "CoordinatorBoardRowsReader.cs",
                "CoordinatorCroBoardRowsReader.cs",
                "PlanningCalendarPayloadReader.cs",
            }
            .Select(fileName => Path.Combine(ordersInfrastructureRoot, fileName))
            .Where(File.Exists)
            .ToList();

        Assert.NotEmpty(planningFiles);

        var violations = planningFiles
            .Select(file => new
            {
                File = file,
                Lines = File.ReadAllLines(file).Length,
            })
            .Where(x => x.Lines > 500)
            .Select(x => $"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), x.File)}: {x.Lines} lines")
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Orders planning calendar Infrastructure files must stay <= 500 lines:{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void OrdersCore_handlers_depend_on_single_dedicated_port()
    {
        var applicationAssembly = typeof(Remodul.Orders.Application.UseCases.OrdersCore.CreateOrderCommand).Assembly;

        var handlerTypes = applicationAssembly.GetTypes()
            .Where(t => t.Namespace == "Remodul.Orders.Application.UseCases.OrdersCore")
            .Where(t => t.IsClass && !t.IsAbstract && t.Name.EndsWith("Handler", StringComparison.Ordinal))
            .ToList();

        Assert.NotEmpty(handlerTypes);

        var violations = new List<string>();
        foreach (var handlerType in handlerTypes)
        {
            var ctor = handlerType.GetConstructors().SingleOrDefault();
            if (ctor is null)
            {
                violations.Add($"{handlerType.FullName}: no public constructor");
                continue;
            }

            var parameters = ctor.GetParameters();
            if (parameters.Length != 1)
            {
                violations.Add($"{handlerType.FullName}: constructor parameters count = {parameters.Length}");
                continue;
            }

            var portType = parameters[0].ParameterType;
            var isDedicatedPort = string.Equals(portType.Namespace, "Remodul.Orders.Application.Ports", StringComparison.Ordinal)
                && portType.IsInterface
                && portType.Name.StartsWith("IOrder", StringComparison.Ordinal);
            if (!isDedicatedPort)
                violations.Add($"{handlerType.FullName}: constructor dependency {portType.FullName} is not a dedicated Orders CQRS port");
        }

        Assert.True(
            violations.Count == 0,
            $"OrdersCore handlers must depend on exactly one dedicated port. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Orders_module_registration_does_not_bind_core_ports_to_legacy_runtime_repository()
    {
        var registrationFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrdersModuleRegistration.cs");

        var content = File.ReadAllText(registrationFile);

        Assert.DoesNotContain("IOrderCommandStore>(sp => sp.GetRequiredService<OrdersRepository>()", content, StringComparison.Ordinal);
        Assert.DoesNotContain("IOrderReadModelQuery>(sp => sp.GetRequiredService<OrdersRepository>()", content, StringComparison.Ordinal);
        Assert.DoesNotContain("IOrderCommandStore>(sp => sp.GetRequiredService<OrdersRuntimeGateway>()", content, StringComparison.Ordinal);
        Assert.DoesNotContain("IOrderReadModelQuery>(sp => sp.GetRequiredService<OrdersRuntimeGateway>()", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Orders_module_registration_does_not_bind_legacy_runtime_repository_for_non_core_ports()
    {
        var registrationFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrdersModuleRegistration.cs");

        var content = File.ReadAllText(registrationFile);

        Assert.DoesNotContain("AddScoped<OrdersRepository>()", content, StringComparison.Ordinal);
        Assert.DoesNotContain("GetRequiredService<OrdersRepository>()", content, StringComparison.Ordinal);

        Assert.DoesNotContain("IOrdersActorsRepository>(sp => sp.GetRequiredService<OrdersRepository>()", content, StringComparison.Ordinal);
        Assert.DoesNotContain("IOrdersWorkforceRepository>(sp => sp.GetRequiredService<OrdersRepository>()", content, StringComparison.Ordinal);
        Assert.DoesNotContain("IOrdersDocumentsRepository>(sp => sp.GetRequiredService<OrdersRepository>()", content, StringComparison.Ordinal);
        Assert.DoesNotContain("IOrdersPlanningNotificationsRepository>(sp => sp.GetRequiredService<OrdersRepository>()", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Orders_module_registration_does_not_bind_removed_operational_or_dependencies_legacy_types()
    {
        var registrationFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrdersModuleRegistration.cs");

        var content = File.ReadAllText(registrationFile);

        Assert.DoesNotContain("EfOrdersOperationalPorts", content, StringComparison.Ordinal);
        Assert.DoesNotContain("OrdersRuntimeEngine.Dependencies", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Orders_module_registration_binds_foreman_workflow_write_port_to_application_facade()
    {
        var registrationFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrdersModuleRegistration.cs");

        var adapterFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "EfOrderForemanWorkflowWriteAdapter.cs");

        var registration = File.ReadAllText(registrationFile);
        var adapter = File.Exists(adapterFile) ? File.ReadAllText(adapterFile) : string.Empty;

        Assert.Contains("AddScoped<OrderForemanWorkflowWriteFacade>()", registration, StringComparison.Ordinal);
        Assert.Contains(
            "AddScoped<IOrderForemanWorkflowWritePort>(sp => sp.GetRequiredService<OrderForemanWorkflowWriteFacade>())",
            registration,
            StringComparison.Ordinal);
        Assert.DoesNotContain(
            "AddScoped<IOrderForemanWorkflowWritePort>(sp => sp.GetRequiredService<EfOrderForemanWorkflowWriteAdapter>())",
            registration,
            StringComparison.Ordinal);
        Assert.DoesNotContain(": IOrderForemanWorkflowWritePort", adapter, StringComparison.Ordinal);
    }

    [Fact]
    public void Foreman_issue_write_slice_should_not_go_through_legacy_adapter()
    {
        var root = ArchitectureTestCommon.BackendSrcRoot();
        var facadeFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "UseCases",
            "ForemanWorkflow",
            "OrderForemanWorkflowWriteFacade.cs");
        var legacyPortFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "Ports",
            "IOrderForemanLegacyWorkflowWritePort.cs");
        var adapterFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "EfOrderForemanWorkflowWriteAdapter.cs");
        var legacyHandlerFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowCommandHandlerEf.DuringAndIssues.cs");

        var facade = File.ReadAllText(facadeFile);
        var legacyPort = File.Exists(legacyPortFile) ? File.ReadAllText(legacyPortFile) : string.Empty;
        var adapter = File.Exists(adapterFile) ? File.ReadAllText(adapterFile) : string.Empty;
        var legacyHandler = File.Exists(legacyHandlerFile) ? File.ReadAllText(legacyHandlerFile) : string.Empty;

        Assert.Contains("ForemanIssueUseCases", facade, StringComparison.Ordinal);
        Assert.DoesNotContain("legacyPort.ReportTowarIssue", facade, StringComparison.Ordinal);
        Assert.DoesNotContain("legacyPort.ReportScopeIssue", facade, StringComparison.Ordinal);
        Assert.DoesNotContain("legacyPort.DecideScopeIssue", facade, StringComparison.Ordinal);

        Assert.DoesNotContain("ReportTowarIssue(", legacyPort, StringComparison.Ordinal);
        Assert.DoesNotContain("ReportScopeIssue(", legacyPort, StringComparison.Ordinal);
        Assert.DoesNotContain("DecideScopeIssue(", legacyPort, StringComparison.Ordinal);

        Assert.DoesNotContain("ReportTowarIssue(", adapter, StringComparison.Ordinal);
        Assert.DoesNotContain("ReportScopeIssue(", adapter, StringComparison.Ordinal);
        Assert.DoesNotContain("DecideScopeIssue(", adapter, StringComparison.Ordinal);

        Assert.DoesNotContain("ReportTowarIssue(", legacyHandler, StringComparison.Ordinal);
        Assert.DoesNotContain("ReportScopeIssue(", legacyHandler, StringComparison.Ordinal);
        Assert.DoesNotContain("DecideScopeIssue(", legacyHandler, StringComparison.Ordinal);
    }

    [Fact]
    public void Foreman_start_before_write_slice_should_not_go_through_legacy_adapter()
    {
        var root = ArchitectureTestCommon.BackendSrcRoot();
        var facadeFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "UseCases",
            "ForemanWorkflow",
            "OrderForemanWorkflowWriteFacade.cs");
        var legacyPortFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "Ports",
            "IOrderForemanLegacyWorkflowWritePort.cs");
        var adapterFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "EfOrderForemanWorkflowWriteAdapter.cs");
        var legacyHandlerFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowCommandHandlerEf.WorkflowAndSync.cs");

        var facade = File.ReadAllText(facadeFile);
        var legacyPort = File.Exists(legacyPortFile) ? File.ReadAllText(legacyPortFile) : string.Empty;
        var adapter = File.Exists(adapterFile) ? File.ReadAllText(adapterFile) : string.Empty;
        var legacyHandler = File.Exists(legacyHandlerFile) ? File.ReadAllText(legacyHandlerFile) : string.Empty;

        Assert.Contains("ForemanWorkflowUseCases", facade, StringComparison.Ordinal);
        Assert.DoesNotContain("legacyPort.StartBefore", facade, StringComparison.Ordinal);

        Assert.DoesNotContain("StartBefore(", legacyPort, StringComparison.Ordinal);
        Assert.DoesNotContain("StartBefore(", adapter, StringComparison.Ordinal);
        Assert.DoesNotContain("StartBefore(", legacyHandler, StringComparison.Ordinal);
    }

    [Fact]
    public void Foreman_before_after_workflow_slice_should_not_go_through_legacy_adapter()
    {
        var root = ArchitectureTestCommon.BackendSrcRoot();
        var facadeFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "UseCases",
            "ForemanWorkflow",
            "OrderForemanWorkflowWriteFacade.cs");
        var legacyPortFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "Ports",
            "IOrderForemanLegacyWorkflowWritePort.cs");
        var adapterFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "EfOrderForemanWorkflowWriteAdapter.cs");
        var legacyHandlerFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowCommandHandlerEf.WorkflowAndSync.cs");

        var facade = File.ReadAllText(facadeFile);
        var legacyPort = File.Exists(legacyPortFile) ? File.ReadAllText(legacyPortFile) : string.Empty;
        var adapter = File.Exists(adapterFile) ? File.ReadAllText(adapterFile) : string.Empty;
        var legacyHandler = File.Exists(legacyHandlerFile) ? File.ReadAllText(legacyHandlerFile) : string.Empty;

        Assert.Contains("workflowUseCases.SubmitBefore", facade, StringComparison.Ordinal);
        Assert.Contains("workflowUseCases.SubmitAfter", facade, StringComparison.Ordinal);
        Assert.Contains("workflowUseCases.FinalizeAfter", facade, StringComparison.Ordinal);
        Assert.Contains("workflowUseCases.DecideBefore", facade, StringComparison.Ordinal);
        Assert.Contains("workflowUseCases.DecideAfter", facade, StringComparison.Ordinal);

        foreach (var methodName in new[] { "SubmitBefore", "SubmitAfter", "FinalizeAfter", "DecideBefore", "DecideAfter" })
        {
            Assert.DoesNotContain($"legacyPort.{methodName}", facade, StringComparison.Ordinal);
            Assert.DoesNotContain($"{methodName}(", legacyPort, StringComparison.Ordinal);
            Assert.DoesNotContain($"{methodName}(", adapter, StringComparison.Ordinal);
            Assert.DoesNotContain($"{methodName}(", legacyHandler, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void Foreman_media_write_slice_should_not_go_through_legacy_adapter()
    {
        var root = ArchitectureTestCommon.BackendSrcRoot();
        var facadeFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "UseCases",
            "ForemanWorkflow",
            "OrderForemanWorkflowWriteFacade.cs");
        var legacyPortFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "Ports",
            "IOrderForemanLegacyWorkflowWritePort.cs");
        var adapterFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "EfOrderForemanWorkflowWriteAdapter.cs");
        var legacyMediaFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowCommandHandlerEf.Media.cs");

        var facade = File.ReadAllText(facadeFile);
        var legacyPort = File.Exists(legacyPortFile) ? File.ReadAllText(legacyPortFile) : string.Empty;
        var adapter = File.Exists(adapterFile) ? File.ReadAllText(adapterFile) : string.Empty;
        var legacyMedia = File.Exists(legacyMediaFile) ? File.ReadAllText(legacyMediaFile) : string.Empty;

        foreach (var methodName in new[] { "InitMedia", "UploadMediaContent", "CompleteMedia", "CompleteMediaReplacement", "UpdateMediaTags", "ArchiveMedia" })
        {
            Assert.Contains($"mediaUseCases.{methodName}", facade, StringComparison.Ordinal);
            Assert.DoesNotContain($"legacyPort.{methodName}", facade, StringComparison.Ordinal);
            Assert.DoesNotContain($"{methodName}(", legacyPort, StringComparison.Ordinal);
            Assert.DoesNotContain($"{methodName}(", adapter, StringComparison.Ordinal);
            Assert.DoesNotContain($"{methodName}(", legacyMedia, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void Foreman_legacy_write_surface_should_be_physically_removed()
    {
        var root = ArchitectureTestCommon.BackendSrcRoot();
        var facadeFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "UseCases",
            "ForemanWorkflow",
            "OrderForemanWorkflowWriteFacade.cs");
        var registrationFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrdersModuleRegistration.cs");
        var removedFiles = new[]
        {
            Path.Combine(root, "Remodul.Orders.Application", "Ports", "IOrderForemanLegacyWorkflowWritePort.cs"),
            Path.Combine(root, "Remodul.Orders.Infrastructure", "Persistence", "Orders", "EfOrderForemanWorkflowWriteAdapter.cs"),
            Path.Combine(root, "Remodul.Orders.Infrastructure", "Persistence", "Orders", "OrderForemanWorkflowCommandHandlerEf.cs"),
            Path.Combine(root, "Remodul.Orders.Infrastructure", "Persistence", "Orders", "OrderForemanWorkflowCommandHandlerEf.DuringAndIssues.cs"),
            Path.Combine(root, "Remodul.Orders.Infrastructure", "Persistence", "Orders", "OrderForemanWorkflowCommandHandlerEf.Helpers.cs"),
            Path.Combine(root, "Remodul.Orders.Infrastructure", "Persistence", "Orders", "OrderForemanWorkflowCommandHandlerEf.Media.cs"),
            Path.Combine(root, "Remodul.Orders.Infrastructure", "Persistence", "Orders", "OrderForemanWorkflowCommandHandlerEf.WorkflowAndSync.cs"),
        };

        var existingFiles = removedFiles
            .Where(File.Exists)
            .Select(x => Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), x))
            .ToList();
        var facade = File.ReadAllText(facadeFile);
        var registration = File.ReadAllText(registrationFile);

        Assert.True(
            existingFiles.Count == 0,
            $"Foreman legacy writer files must be removed after the strangler is complete. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, existingFiles)}");
        Assert.DoesNotContain("legacyPort", facade, StringComparison.Ordinal);
        Assert.DoesNotContain("IOrderForemanLegacyWorkflowWritePort", registration, StringComparison.Ordinal);
        Assert.DoesNotContain("EfOrderForemanWorkflowWriteAdapter", registration, StringComparison.Ordinal);
        Assert.DoesNotContain("OrderForemanWorkflowCommandHandlerEf", registration, StringComparison.Ordinal);
    }

    [Fact]
    public void Foreman_mutation_idempotency_should_be_hardened_in_database()
    {
        var apiRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Api");
        var migrationsRoot = Path.Combine(
            apiRoot,
            "Infrastructure",
            "Persistence",
            "Migrations");

        var migrationContent = string.Join(
            Environment.NewLine,
            Directory.EnumerateFiles(migrationsRoot, "*.cs", SearchOption.TopDirectoryOnly)
                .Where(file => !file.EndsWith(".Designer.cs", StringComparison.OrdinalIgnoreCase))
                .Select(File.ReadAllText));

        var hasMutationLedger =
            migrationContent.Contains("foreman_mutation_log", StringComparison.Ordinal)
            && migrationContent.Contains("OrderId", StringComparison.Ordinal)
            && migrationContent.Contains("EventType", StringComparison.Ordinal)
            && migrationContent.Contains("MutationId", StringComparison.Ordinal)
            && migrationContent.Contains("unique: true", StringComparison.Ordinal);

        var hasFilteredUniqueHistoryIndex =
            migrationContent.Contains("IX_history_OrderId_EventType_MutationId", StringComparison.Ordinal)
            && migrationContent.Contains("unique: true", StringComparison.Ordinal)
            && migrationContent.Contains("\"MutationId\" IS NOT NULL", StringComparison.Ordinal)
            && migrationContent.Contains("\"EventType\" LIKE 'Foreman%'", StringComparison.Ordinal);

        Assert.True(
            hasMutationLedger || hasFilteredUniqueHistoryIndex,
            $"Foreman mutation idempotency must be protected by a DB unique constraint: either orders.foreman_mutation_log or a filtered unique history index. Plan: {ArchitectureTestCommon.PlanReference}");
    }

    [Fact]
    public void Stage_data_update_writer_should_delegate_to_application_use_case()
    {
        var root = ArchitectureTestCommon.BackendSrcRoot();
        var handlerFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "Commands",
            "OrdersUpdateStageDataCommandHandlerEf.cs");
        var useCaseFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "UseCases",
            "StageData",
            "OrderStageDataUpdateUseCase.cs");
        var storePortFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "Ports",
            "IOrderStageDataCommandStore.cs");
        var notificationPortFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "Ports",
            "IOrderStageDataNotificationPort.cs");

        var handler = File.ReadAllText(handlerFile);
        var handlerLines = handler
            .Split(Environment.NewLine)
            .Count(line => !string.IsNullOrWhiteSpace(line));

        Assert.True(File.Exists(useCaseFile), "Stage-data update must have an Application use-case.");
        Assert.True(File.Exists(storePortFile), "Stage-data update must load and persist through an Application port.");
        Assert.True(File.Exists(notificationPortFile), "Stage-data notifications must be sent through an Application port after save.");
        Assert.Contains("OrderStageDataUpdateUseCase", handler, StringComparison.Ordinal);
        Assert.DoesNotContain("new OrderV2HistoryEntryEntity", handler, StringComparison.Ordinal);
        Assert.DoesNotContain("OrderActionPushNotifier", handler, StringComparison.Ordinal);
        Assert.DoesNotContain("SaveChangesAsync", handler, StringComparison.Ordinal);
        Assert.True(
            handlerLines <= 180,
            $"OrdersUpdateStageDataCommandHandlerEf should be a thin adapter after extraction, not a 500+ LOC transaction script. Current nonblank LOC: {handlerLines}");
    }

    [Fact]
    public void Foreman_issue_use_case_should_stay_inside_application_boundary()
    {
        var useCaseFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Application",
            "UseCases",
            "ForemanWorkflow",
            "ForemanIssueUseCases.cs");

        Assert.True(File.Exists(useCaseFile), "Foreman issue write logic should live in an Application use-case.");

        var content = File.ReadAllText(useCaseFile);
        var forbiddenFragments = new[]
        {
            "Microsoft.AspNetCore",
            "StatusCodes",
            "Results.Json",
            "DbContext",
            "OrderV2OrderEntity",
            "_db.",
        };

        var violations = forbiddenFragments
            .Where(fragment => content.Contains(fragment, StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Foreman issue use-case must not depend on ASP.NET or EF infrastructure. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_use_case_should_stay_inside_application_boundary()
    {
        var useCaseFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Application",
            "UseCases",
            "ForemanWorkflow",
            "ForemanWorkflowUseCases.cs");

        Assert.True(File.Exists(useCaseFile), "Foreman workflow write logic should live in an Application use-case.");

        var content = File.ReadAllText(useCaseFile);
        var forbiddenFragments = new[]
        {
            "Microsoft.AspNetCore",
            "StatusCodes",
            "Results.Json",
            "DbContext",
            "OrderV2OrderEntity",
            "_db.",
        };

        var violations = forbiddenFragments
            .Where(fragment => content.Contains(fragment, StringComparison.Ordinal))
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow use-case must not depend on ASP.NET or EF infrastructure. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_write_use_cases_should_use_dedicated_command_store_port()
    {
        var root = ArchitectureTestCommon.BackendSrcRoot();
        var portFile = Path.Combine(
            root,
            "Remodul.Orders.Application",
            "Ports",
            "IOrderForemanCommandStore.cs");
        var adapterFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "EfOrderForemanCommandStore.cs");
        var registrationFile = Path.Combine(
            root,
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrdersModuleRegistration.cs");

        Assert.True(File.Exists(portFile), "Foreman write use-cases need an Application command-store port.");
        Assert.True(File.Exists(adapterFile), "Foreman command-store EF access should be isolated in an Infrastructure adapter.");

        var registration = File.ReadAllText(registrationFile);
        Assert.Contains("AddScoped<IOrderForemanCommandStore, EfOrderForemanCommandStore>()", registration, StringComparison.Ordinal);
    }

    [Fact]
    public void Foreman_legacy_write_adapter_should_not_publish_workflow_notifications_directly()
    {
        var adapterFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "EfOrderForemanWorkflowWriteAdapter.cs");

        var content = File.Exists(adapterFile) ? File.ReadAllText(adapterFile) : string.Empty;

        Assert.DoesNotContain("IOrdersRealtimePublisher", content, StringComparison.Ordinal);
        Assert.DoesNotContain("OrdersRealtimeNotificationFactory", content, StringComparison.Ordinal);
        Assert.DoesNotContain("ExecuteWorkflowMutation", content, StringComparison.Ordinal);
        Assert.DoesNotContain("PublishWorkflowChanged", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Foreman_media_lock_policy_should_not_live_in_infrastructure_handler()
    {
        var helperFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowCommandHandlerEf.Helpers.cs");

        var content = File.Exists(helperFile) ? File.ReadAllText(helperFile) : string.Empty;

        Assert.DoesNotContain("private static bool IsMediaContextLocked", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Foreman_workflow_command_handler_should_use_foreman_media_storage_port()
    {
        var handlerFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowCommandHandlerEf.cs");
        var mediaFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowCommandHandlerEf.Media.cs");

        if (File.Exists(handlerFile))
            Assert.DoesNotContain("IOrderDocumentStorage", File.ReadAllText(handlerFile), StringComparison.Ordinal);
        if (File.Exists(mediaFile))
            Assert.DoesNotContain("_orderDocumentStorage", File.ReadAllText(mediaFile), StringComparison.Ordinal);
    }

    [Fact]
    public void Foreman_media_shot_key_policy_should_not_live_in_infrastructure_handler()
    {
        var mediaFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowCommandHandlerEf.Media.cs");

        var content = File.Exists(mediaFile) ? File.ReadAllText(mediaFile) : string.Empty;

        Assert.DoesNotContain("string.Equals(context, \"during\"", content, StringComparison.Ordinal);
        Assert.DoesNotContain("string.Equals(context, \"during_cro\"", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Orders_legacy_runtime_and_operational_files_are_physically_removed()
    {
        var ordersPersistenceRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var removedLegacyFileNames = new[]
        {
            "OrdersRuntimeEngine.SharedQueries.cs",
            "OrdersRuntimeEngine.CoreDocuments.cs",
            "OrdersRuntimeEngine.ActorsWorkforce.cs",
            "OrdersRuntimeEngine.WorkflowPlanning.cs",
            "OrdersRuntimeEngine.Dependencies.cs",
            "EfOrdersOperationalPorts.cs",
        };

        var existingLegacyPaths = removedLegacyFileNames
            .Select(fileName => Path.Combine(ordersPersistenceRoot, fileName))
            .Where(File.Exists)
            .ToList();

        Assert.True(
            existingLegacyPaths.Count == 0,
            $"Legacy Orders runtime files should be physically removed. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, existingLegacyPaths.Select(x => Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), x)))}");
    }

    [Fact]
    public void Orders_infrastructure_runtime_files_should_not_exceed_max_lines()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var files = Directory.EnumerateFiles(ordersRuntimeRoot, "*.cs", SearchOption.TopDirectoryOnly)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        const int maxAllowedLines = 1500;
        var violations = files
            .Select(file => new { File = file, Lines = File.ReadLines(file).Count() })
            .Where(x => x.Lines > maxAllowedLines)
            .Select(x => $"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), x.File)} -> {x.Lines} lines (max: {maxAllowedLines})")
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Orders runtime files exceed allowed size. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Orders_read_side_projection_files_should_stay_small()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var guardedFileNames = new HashSet<string>(StringComparer.Ordinal)
        {
            "OrderDetailsQueryHandlerEf.cs",
        };

        var guardedFilePrefixes = new[]
        {
            "OrderState",
            "PartnerOrderView",
        };

        const int maxAllowedNonBlankLines = 300;
        var files = Directory.EnumerateFiles(ordersRuntimeRoot, "*.cs", SearchOption.TopDirectoryOnly)
            .Where(path => guardedFileNames.Contains(Path.GetFileName(path))
                || Path.GetFileName(path).EndsWith("ProjectionBuilder.cs", StringComparison.Ordinal)
                || guardedFilePrefixes.Any(prefix => Path.GetFileName(path).StartsWith(prefix, StringComparison.Ordinal)))
            .ToList();

        var violations = files
            .Select(file => new
            {
                File = file,
                NonBlankLines = File.ReadLines(file).Count(line => !string.IsNullOrWhiteSpace(line)),
            })
            .Where(x => x.NonBlankLines > maxAllowedNonBlankLines)
            .Select(x => $"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), x.File)} -> {x.NonBlankLines} nonblank LOC (max: {maxAllowedNonBlankLines})")
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Orders read-side projection files should stay small and focused. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_command_partial_aggregate_should_not_grow()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var files = Directory.EnumerateFiles(ordersRuntimeRoot, "OrderForemanWorkflowCommandHandlerEf*.cs", SearchOption.TopDirectoryOnly)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        const int maxAllowedAggregateLines = 3800;
        if (files.Count == 0)
            return;

        var totalLines = files.Sum(file => File.ReadLines(file).Count());

        Assert.True(
            totalLines <= maxAllowedAggregateLines,
            $"OrderForemanWorkflowCommandHandlerEf partial aggregate is too large: {totalLines} lines (max: {maxAllowedAggregateLines}). " +
            $"This is a temporary debt budget for the foreman workflow extraction, not the target design. Plan: {ArchitectureTestCommon.PlanReference}");
    }

    [Fact]
    public void Foreman_workflow_command_and_query_paths_should_not_search_history_payload_json_by_contains()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var files = Directory.EnumerateFiles(ordersRuntimeRoot, "OrderForemanWorkflowCommandHandlerEf*.cs", SearchOption.TopDirectoryOnly)
            .Concat(new[] { Path.Combine(ordersRuntimeRoot, "OrderForemanWorkflowQueryHandlerEf.cs") })
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Where(File.Exists)
            .ToList();

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (lines[i].Contains("PayloadJson.Contains", StringComparison.Ordinal))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {lines[i].Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow command/query path must use queryable history metadata instead of PayloadJson.Contains. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_media_preview_query_should_use_application_media_storage_port()
    {
        var queryFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanMediaPreviewQuery.cs");

        var content = File.ReadAllText(queryFile);

        Assert.Contains("ForemanMediaPreviewUseCase", content, StringComparison.Ordinal);
        Assert.DoesNotContain("IOrderDocumentStorage", content, StringComparison.Ordinal);
        Assert.DoesNotContain("OpenRead(", content, StringComparison.Ordinal);
        Assert.DoesNotContain("IsPathWithinRoot(", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Foreman_workflow_command_handler_should_not_append_history_directly()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var files = Directory.EnumerateFiles(ordersRuntimeRoot, "OrderForemanWorkflowCommandHandlerEf*.cs", SearchOption.TopDirectoryOnly)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (lines[i].Contains("_db.Set<OrderV2HistoryEntryEntity>().Add", StringComparison.Ordinal))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {lines[i].Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow command handler must append foreman events through IOrderForemanHistoryStore. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Production_foreman_history_events_are_appended_only_by_foreman_history_store()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var root = ArchitectureTestCommon.FindRepositoryRoot();
        var files = Directory.EnumerateFiles(ordersRuntimeRoot, "*.cs", SearchOption.AllDirectories)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}TestSupport{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !string.Equals(Path.GetFileName(x), "EfForemanHistoryStore.cs", StringComparison.Ordinal))
            .ToList();

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (!lines[i].Contains("_db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity", StringComparison.Ordinal))
                    continue;

                var block = string.Join(Environment.NewLine, lines.Skip(i).Take(24));
                if (block.Contains("EventType = \"Foreman", StringComparison.Ordinal)
                    || block.Contains("ForemanHistoryEventKindPersistenceMapper.ToWire", StringComparison.Ordinal))
                {
                    violations.Add($"{Path.GetRelativePath(root, file)}:{i + 1} -> {lines[i].Trim()}");
                }
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Production foreman history events must be appended through IOrderForemanHistoryStore so queryable metadata is populated explicitly. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_command_handler_should_not_query_history_directly()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var files = Directory.EnumerateFiles(ordersRuntimeRoot, "OrderForemanWorkflowCommandHandlerEf*.cs", SearchOption.TopDirectoryOnly)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (!lines[i].Contains("_db.Set<OrderV2HistoryEntryEntity>()", StringComparison.Ordinal))
                    continue;

                var nearbyLines = lines
                    .Skip(i)
                    .Take(8)
                    .ToArray();
                if (nearbyLines.Any(line => line.Contains("\"Foreman", StringComparison.Ordinal)))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {lines[i].Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow command handler must query foreman events through IOrderForemanHistoryStore. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_command_handler_should_not_pass_raw_event_literals_to_history_helpers()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var files = Directory.EnumerateFiles(ordersRuntimeRoot, "OrderForemanWorkflowCommandHandlerEf*.cs", SearchOption.TopDirectoryOnly)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var helperCalls = new[]
        {
            "IsMutationDuplicate(",
            "FindPayloadByMutation(",
            "FindLatestPayloadByMediaId(",
        };

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                if (helperCalls.Any(line.Contains) && line.Contains("\"Foreman", StringComparison.Ordinal))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow history helper calls must use ForemanHistoryEventKind, not raw event strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_query_status_projection_should_not_query_issue_history_by_raw_event_strings()
    {
        var queryFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowQueryHandlerEf.cs");

        var lines = File.ReadAllLines(queryFile);
        var violations = new List<string>();
        for (var i = 0; i < lines.Length; i++)
        {
            var line = lines[i];
            if (line.Contains("\"ForemanIssue", StringComparison.Ordinal))
                violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), queryFile)}:{i + 1} -> {line.Trim()}");
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow query status projection must use IOrderForemanHistoryStore for issue history lookups. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_query_media_projection_should_not_query_media_history_by_raw_event_strings()
    {
        var queryFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowQueryHandlerEf.cs");

        var lines = File.ReadAllLines(queryFile);
        var violations = new List<string>();
        for (var i = 0; i < lines.Length; i++)
        {
            var line = lines[i];
            if (line.Contains("\"ForemanMedia", StringComparison.Ordinal))
                violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), queryFile)}:{i + 1} -> {line.Trim()}");
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow query media projection must use IOrderForemanHistoryStore for media history lookups. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_query_cro_projection_should_not_query_cro_history_by_raw_event_strings()
    {
        var queryFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowQueryHandlerEf.cs");

        var forbiddenFragments = new[]
        {
            "\"ForemanDuringCompleted\"",
            "\"ForemanDuringCroGasSaved\"",
            "\"ForemanDuringCroGasCleared\"",
        };

        var lines = File.ReadAllLines(queryFile);
        var violations = new List<string>();
        for (var i = 0; i < lines.Length; i++)
        {
            var line = lines[i];
            if (forbiddenFragments.Any(line.Contains))
                violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), queryFile)}:{i + 1} -> {line.Trim()}");
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow query CRO projection must use IOrderForemanHistoryStore for CRO history lookups. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_query_handler_should_delegate_projection_slices()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");
        var queryFile = Path.Combine(ordersRuntimeRoot, "OrderForemanWorkflowQueryHandlerEf.cs");

        var forbiddenMembers = new[]
        {
            "BuildBeforeAttempts(",
            "BuildAfterAttempts(",
            "LoadCompletedMedia(",
            "BuildMediaSummary(",
            "BuildStepPhotos(",
            "BuildBeforeDraft(",
            "BuildAfterDraft(",
            "BuildDuringObjects(",
            "LoadWarehousemanReceiptSlotsByObject(",
            "BuildDuringCompletion(",
            "BuildCroGas(",
            "BuildStepStatuses(",
            "BuildStatusInfo(",
            "BuildWorkflowProgress(",
        };

        var lines = File.ReadAllLines(queryFile);
        var violations = forbiddenMembers
            .Where(member => lines.Any(line => line.Contains(member, StringComparison.Ordinal)
                                               && line.Contains("private", StringComparison.Ordinal)))
            .ToList();

        var expectedBuilderFiles = new[]
        {
            "OrderForemanWorkflowAttemptProjectionBuilder.cs",
            "OrderForemanWorkflowMediaProjectionBuilder.cs",
            "OrderForemanWorkflowDuringProjectionBuilder.cs",
            "OrderForemanWorkflowCroGasProjectionBuilder.cs",
            "OrderForemanWorkflowStatusProjectionBuilder.cs",
        };
        violations.AddRange(
            expectedBuilderFiles
                .Where(fileName => !File.Exists(Path.Combine(ordersRuntimeRoot, fileName)))
                .Select(fileName => $"missing {fileName}"));

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow query handler must delegate projection slices to focused builders. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_attempt_history_builders_should_use_foreman_history_store()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var files = new[]
        {
            Path.Combine(ordersRuntimeRoot, "BeforeAttemptHistoryBuilder.cs"),
            Path.Combine(ordersRuntimeRoot, "AfterAttemptHistoryBuilder.cs"),
        };

        var forbiddenFragments = new[]
        {
            "DbContext",
            "OrderV2HistoryEntryEntity",
            "\"Foreman",
        };

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                if (forbiddenFragments.Any(line.Contains))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman attempt history builders must consume typed IOrderForemanHistoryStore streams, not EF history entities or raw wire event strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_during_read_helpers_should_use_foreman_history_store()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var files = new[]
        {
            Path.Combine(ordersRuntimeRoot, "DuringObjectIdentityReader.cs"),
            Path.Combine(ordersRuntimeRoot, "DuringObjectTopologyReader.cs"),
            Path.Combine(ordersRuntimeRoot, "ForemanDuringMediaReader.cs"),
        };

        var forbiddenFragments = new[]
        {
            "OrderV2HistoryEntryEntity",
            "\"Foreman",
        };

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                if (forbiddenFragments.Any(line.Contains))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman during read helpers must consume typed IOrderForemanHistoryStore streams, not history entities or raw wire event strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Partner_detail_foreman_media_fallback_should_use_foreman_history_store()
    {
        var detailsFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderDetailsQueryHandlerEf.cs");

        var forbiddenFragments = new[]
        {
            "\"ForemanMediaCompleted\"",
            "\"ForemanMediaArchived\"",
            "\"ForemanMediaTagsUpdated\"",
        };

        var lines = File.ReadAllLines(detailsFile);
        var violations = new List<string>();
        for (var i = 0; i < lines.Length; i++)
        {
            var line = lines[i];
            if (forbiddenFragments.Any(line.Contains))
                violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), detailsFile)}:{i + 1} -> {line.Trim()}");
        }

        Assert.True(
            violations.Count == 0,
            $"Partner detail fallback media projections must consume typed IOrderForemanHistoryStore reads, not raw foreman media wire strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Order_state_projection_should_use_foreman_history_store_for_issue_flags()
    {
        var projectionFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderStateProjectionBuilder.cs");

        var forbiddenFragments = new[]
        {
            "\"ForemanIssueTowarReported\"",
            "\"ForemanIssueScopeReported\"",
            "\"ForemanIssueScopeDecided\"",
        };

        var lines = File.ReadAllLines(projectionFile);
        var violations = new List<string>();
        for (var i = 0; i < lines.Length; i++)
        {
            var line = lines[i];
            if (forbiddenFragments.Any(line.Contains))
                violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), projectionFile)}:{i + 1} -> {line.Trim()}");
        }

        Assert.True(
            violations.Count == 0,
            $"Order state projection issue flags must use typed IOrderForemanHistoryStore reads, not raw foreman issue wire strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_task_and_list_projections_should_use_foreman_history_store()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var forbiddenByFile = new Dictionary<string, string[]>
        {
            [Path.Combine(ordersRuntimeRoot, "OrdersListQueryHandlerEf.cs")] =
            [
                "\"ForemanBeforePartnerDecided\"",
                "\"ForemanIssueTowarReported\"",
                "\"ForemanIssueScopeReported\"",
                "\"ForemanIssueScopeDecided\"",
            ],
            [Path.Combine(ordersRuntimeRoot, "PartnerPwaTasksQueryHandlerEf.cs")] =
            [
                "\"ForemanAfterPartnerDecided\"",
            ],
            [Path.Combine(ordersRuntimeRoot, "WarehousemanReceiptGateReader.cs")] =
            [
                "\"ForemanAfterSubmitted\"",
                "\"ForemanAfterPartnerDecided\"",
            ],
        };

        var violations = new List<string>();
        foreach (var (file, forbiddenFragments) in forbiddenByFile)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                if (forbiddenFragments.Any(line.Contains))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman list/task projections must consume typed IOrderForemanHistoryStore reads, not raw foreman wire strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Coordinator_timeline_snapshot_should_use_typed_foreman_history_events()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var forbiddenByFile = new Dictionary<string, string[]>
        {
            [Path.Combine(ordersRuntimeRoot, "OrderCoordinatorTimelineQueryHandlerEf.cs")] =
            [
                "\"Foreman",
                "StartsWith(\"Foreman\"",
            ],
            [Path.Combine(ordersRuntimeRoot, "OrderCoordinatorForemanWorkflowSnapshotBuilder.cs")] =
            [
                "\"ForemanDuringCompleted\"",
                "\"ForemanDuringObjectUpserted\"",
                "\"ForemanDuringCroGasSaved\"",
                "\"ForemanDuringCroGasCleared\"",
            ],
        };

        var violations = new List<string>();
        foreach (var (file, forbiddenFragments) in forbiddenByFile)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                if (forbiddenFragments.Any(line.Contains))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Coordinator timeline/snapshot must use ForemanHistoryEventKind or IOrderForemanHistoryStore instead of raw foreman wire strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void WorkDocumentation_snapshot_and_state_store_should_use_typed_foreman_history_events()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var files = new[]
        {
            Path.Combine(ordersRuntimeRoot, "OrderWorkDocumentationSnapshotService.cs"),
            Path.Combine(ordersRuntimeRoot, "OrderForemanWorkflowStateStore.cs"),
        };

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                if (line.Contains("\"Foreman", StringComparison.Ordinal))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"WorkDocumentation snapshot and foreman state backfill must use ForemanHistoryEventKindPersistenceMapper, not raw foreman wire strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Coordinator_workDocumentation_and_pdf_reads_should_use_typed_foreman_history_events()
    {
        var ordersRuntimeRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");
        var files = new[]
        {
            Path.Combine(ordersRuntimeRoot, "Commands", "OrdersApproveWorkDocumentationCommandHandlerEf.cs"),
            Path.Combine(ordersRuntimeRoot, "Commands", "OrdersConfirmCoordinatorCroGasCommandHandlerEf.cs"),
            Path.Combine(ordersRuntimeRoot, "Pdf", "OrdersWorkDocumentationPdfSourceBuilder.cs"),
        };

        var violations = new List<string>();
        foreach (var file in files)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                if (line.Contains("EventType ==", StringComparison.Ordinal)
                    && line.Contains("\"Foreman", StringComparison.Ordinal))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Coordinator workDocumentation and PDF foreman reads must use ForemanHistoryEventKindPersistenceMapper instead of raw foreman wire strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Planning_calendar_cro_projection_should_use_typed_foreman_history_events()
    {
        var ordersInfrastructureRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");
        var planningFiles = new[]
            {
                "EfOrdersPlanningCalendarReadAdapter.cs",
                "CoordinatorCroBoardRowsReader.cs",
            }
            .Select(fileName => Path.Combine(ordersInfrastructureRoot, fileName))
            .Where(File.Exists)
            .ToList();

        var forbiddenFragments = new[]
        {
            "\"ForemanDuringCompleted\"",
            "\"ForemanDuringCroGasCleared\"",
        };

        var violations = new List<string>();
        foreach (var file in planningFiles)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                if (forbiddenFragments.Any(line.Contains))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Planning calendar CRO projection must use ForemanHistoryEventKindPersistenceMapper, not raw foreman wire strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_command_handler_should_not_declare_domain_rule_hashsets()
    {
        var handlerFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "OrderForemanWorkflowCommandHandlerEf.cs");

        var forbiddenNames = new[]
        {
            "AllowedDuringShotKeys",
            "AllowedCroShotKeys",
            "AllowedCroGasModes",
            "AllowedScopeTypes",
            "AllowedScopeDecisions",
            "AllowedPartnerDecisions",
            "AllowedPhotoTagKinds",
            "AllowedArchiveReasons",
            "AllowedMediaContexts",
            "AllowedMobileSyncPhotoContexts",
            "AllowedDuringPhotoKinds",
            "AllowedMobileSyncWorkflowOperations",
        };

        var lines = File.Exists(handlerFile) ? File.ReadAllLines(handlerFile) : [];
        var violations = new List<string>();
        for (var i = 0; i < lines.Length; i++)
        {
            if (forbiddenNames.Any(lines[i].Contains))
                violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), handlerFile)}:{i + 1} -> {lines[i].Trim()}");
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow closed business values belong to Domain/Application policies, not Infrastructure HashSet fields. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_domain_state_should_not_expose_raw_string_properties()
    {
        var stringProperties = typeof(Remodul.Orders.Domain.Workflow.OrderForemanWorkflowState)
            .GetProperties()
            .Where(property => property.PropertyType == typeof(string))
            .Select(property => property.Name)
            .ToList();

        Assert.True(
            stringProperties.Count == 0,
            $"OrderForemanWorkflowState must keep workflow state as typed domain values. Raw string properties: {string.Join(", ", stringProperties)}");
    }

    [Fact]
    public void Foreman_workflow_state_machine_should_not_contain_wire_state_literals()
    {
        var stateMachineFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Domain",
            "Workflow",
            "OrderForemanWorkflowStateMachine.cs");

        var forbiddenLiterals = new[]
        {
            "\"before\"",
            "\"during\"",
            "\"after\"",
            "\"done\"",
            "\"not_started\"",
            "\"in_progress\"",
            "\"submitted\"",
            "\"confirmed\"",
            "\"not_requested\"",
            "\"pending\"",
            "\"approved\"",
            "\"rejected\"",
        };

        var lines = File.ReadAllLines(stateMachineFile);
        var violations = new List<string>();
        for (var i = 0; i < lines.Length; i++)
        {
            if (forbiddenLiterals.Any(lines[i].Contains))
                violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), stateMachineFile)}:{i + 1} -> {lines[i].Trim()}");
        }

        Assert.True(
            violations.Count == 0,
            $"OrderForemanWorkflowStateMachine must not normalize or compare workflow wire strings. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_domain_should_not_own_wire_or_persistence_mappers()
    {
        var workflowRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Domain",
            "Workflow");
        var targetFiles = new[]
        {
            Path.Combine(workflowRoot, "ForemanWorkflowVocabulary.cs"),
            Path.Combine(workflowRoot, "ForemanHistoryEventKind.cs"),
            Path.Combine(workflowRoot, "ForemanMediaCapturePolicy.cs"),
            Path.Combine(workflowRoot, "ForemanMediaWorkflowPolicy.cs"),
            Path.Combine(workflowRoot, "OrderForemanWorkflowStateMachine.cs"),
            Path.Combine(workflowRoot, "OrderForemanWorkflowStateTypes.cs"),
        };
        var forbiddenFragments = new[]
        {
            "ForemanMediaContextMapper",
            "ForemanShotKeyMapper",
            "ForemanDecisionMapper",
            "ForemanScopeIssueTypeMapper",
            "ForemanCroGasModeMapper",
            "ForemanArchiveReasonMapper",
            "ForemanPhotoTagKindMapper",
            "ForemanDuringPhotoKindMapper",
            "ForemanMobileSyncMutationTypeMapper",
            "ForemanMobileSyncWorkflowOperationMapper",
            "ForemanHistoryEventKindPersistenceMapper",
            "TryParse(string",
            "ToWire(",
            "string?",
        };

        var violations = new List<string>();
        foreach (var file in targetFiles)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (forbiddenFragments.Any(lines[i].Contains))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {lines[i].Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow Domain must expose typed vocabulary/policies only; wire and DB parsing belongs to Application/Infrastructure mappers. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_workflow_read_and_write_paths_should_not_compare_raw_workflow_state_strings()
    {
        var root = ArchitectureTestCommon.BackendSrcRoot();
        var targets = new[]
        {
            Path.Combine(root, "Remodul.Orders.Application"),
            Path.Combine(root, "Remodul.Orders.Infrastructure"),
        };
        var allowedFiles = new[]
        {
            "OrderForemanWorkflowWireContract.cs",
            "OrderForemanWorkflowWireMapper.cs",
            "OrderForemanWorkflowStatePersistenceMapper.cs",
        };
        var forbiddenFragments = new[]
        {
            "CurrentStep == \"",
            "CurrentStep != \"",
            "CurrentStep is \"",
            "BeforeStatus == \"",
            "BeforeStatus != \"",
            "BeforeStatus is \"",
            "DuringStatus == \"",
            "DuringStatus != \"",
            "DuringStatus is \"",
            "AfterStatus == \"",
            "AfterStatus != \"",
            "AfterStatus is \"",
            "BeforeApprovalState == \"",
            "BeforeApprovalState != \"",
            "BeforeApprovalState is \"",
        };

        var violations = new List<string>();
        foreach (var target in targets)
        {
            var files = Directory.EnumerateFiles(target, "*.cs", SearchOption.AllDirectories)
                .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
                .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
                .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}Migrations{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
                .Where(x => !allowedFiles.Contains(Path.GetFileName(x), StringComparer.OrdinalIgnoreCase))
                .ToList();

            foreach (var file in files)
            {
                var lines = File.ReadAllLines(file);
                for (var i = 0; i < lines.Length; i++)
                {
                    if (forbiddenFragments.Any(lines[i].Contains))
                        violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {lines[i].Trim()}");
                }
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman workflow read/write paths must compare typed workflow values; string boundary belongs to mappers. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Foreman_mobile_sync_value_literals_should_stay_in_wire_mapper()
    {
        var normalizerFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Application",
            "UseCases",
            "ForemanWorkflow",
            "ForemanMobileSyncPayloadNormalizer.cs");
        var forbiddenValueLiterals = new[]
        {
            "\"photo\"",
            "\"workflow\"",
            "\"photo_capture\"",
            "\"during\"",
            "\"during_cro\"",
            "\"required\"",
            "\"during_object_upsert\"",
            "\"cro_gas_upsert\"",
            "\"issue_scope_reported\"",
        };

        var lines = File.ReadAllLines(normalizerFile);
        var violations = new List<string>();
        for (var i = 0; i < lines.Length; i++)
        {
            if (forbiddenValueLiterals.Any(lines[i].Contains))
                violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), normalizerFile)}:{i + 1} -> {lines[i].Trim()}");
        }

        Assert.True(
            violations.Count == 0,
            $"Foreman mobile sync operation/context/status wire values must be parsed/emitted through ForemanWorkflowVocabularyWireMapper. JSON property names may remain in the normalizer. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Orders_command_runtime_adapter_should_not_know_foreman_workflow_handler()
    {
        var adapterFile = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders",
            "EfOrdersCommandRuntimeAdapter.cs");

        var content = File.ReadAllText(adapterFile);

        Assert.DoesNotContain("OrderForemanWorkflowCommandHandlerEf", content, StringComparison.Ordinal);
        Assert.DoesNotContain("IOrderForemanWorkflowWritePort", content, StringComparison.Ordinal);
    }

    [Fact]
    public void Orders_application_and_infrastructure_should_not_use_decision_or_crew_string_literals_outside_domain_mappers()
    {
        var root = ArchitectureTestCommon.BackendSrcRoot();
        var targets = new[]
        {
            Path.Combine(root, "Remodul.Orders.Application"),
            Path.Combine(root, "Remodul.Orders.Infrastructure"),
        };

        var forbiddenLiterals = new[]
        {
            "\"Approved\"",
            "\"Rejected\"",
            "\"Pending\"",
            "\"Completed\"",
        };

        var violations = new List<string>();
        foreach (var target in targets)
        {
            var files = Directory.EnumerateFiles(target, "*.cs", SearchOption.AllDirectories)
                .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
                .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
                .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}Migrations{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
                .Where(x => !x.EndsWith("OrderExceptionDecision.cs", StringComparison.OrdinalIgnoreCase))
                .Where(x => !x.EndsWith("OrderCrewStatus.cs", StringComparison.OrdinalIgnoreCase))
                .ToList();

            foreach (var file in files)
            {
                var lines = File.ReadAllLines(file);
                for (var i = 0; i < lines.Length; i++)
                {
                    var line = lines[i];
                    if (forbiddenLiterals.Any(line.Contains))
                    {
                        violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
                    }
                }
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Orders contains forbidden decision/crew string literals outside domain mappers. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Orders_runtime_adapters_should_not_reference_legacy_runtime_gateway_type()
    {
        var infraRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var adapterFiles = Directory.EnumerateFiles(infraRoot, "Ef*.cs", SearchOption.TopDirectoryOnly)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        Assert.NotEmpty(adapterFiles);

        var violations = new List<string>();
        foreach (var file in adapterFiles)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (lines[i].Contains("OrdersRuntimeGateway", StringComparison.Ordinal))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Orders runtime adapters must not reference legacy OrdersRuntimeGateway. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Orders_runtime_adapters_should_not_reference_legacy_orders_repository_type()
    {
        var infraRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var adapterFiles = Directory.EnumerateFiles(infraRoot, "Ef*.cs", SearchOption.TopDirectoryOnly)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        Assert.NotEmpty(adapterFiles);

        var violations = new List<string>();
        foreach (var file in adapterFiles)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (lines[i].Contains("OrdersRepository", StringComparison.Ordinal))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Orders runtime adapters must not reference legacy OrdersRepository. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void Orders_runtime_should_not_use_foreign_persistence_entities()
    {
        var infraRoot = Path.Combine(
            ArchitectureTestCommon.BackendSrcRoot(),
            "Remodul.Orders.Infrastructure",
            "Persistence",
            "Orders");

        var runtimeFiles = Directory.EnumerateFiles(infraRoot, "*.cs", SearchOption.TopDirectoryOnly)
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .Where(x => !x.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var forbiddenTypeNames = new[]
        {
            "OrdersIamAccountEntity",
            "OrdersCollaborationPartnershipEntity",
            "OrdersCollaborationContractEntity",
            "OrdersIamAccountRole",
            "OrdersCollaborationContractStatus",
        };

        var violations = new List<string>();
        foreach (var file in runtimeFiles)
        {
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                if (forbiddenTypeNames.Any(line.Contains))
                    violations.Add($"{Path.GetRelativePath(ArchitectureTestCommon.FindRepositoryRoot(), file)}:{i + 1} -> {line.Trim()}");
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Orders runtime must not use foreign persistence entities. Plan: {ArchitectureTestCommon.PlanReference}{Environment.NewLine}" +
            $"{string.Join(Environment.NewLine, violations)}");
    }
}
