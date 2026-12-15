using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;

namespace Remodul.Api.UnitTests;

public sealed class OrdersV2ControllersArchitectureTests
{
    private static readonly string[] ExpectedOrdersV2ControllerNames =
    [
        "OrdersV2ActorsController",
        "OrdersV2CoreController",
        "OrdersV2DocumentsController",
        "OrdersV2ForemanMediaController",
        "OrdersV2ForemanWorkflowController",
        "OrdersV2MobileSyncController",
        "OrdersV2PlanningController",
        "OrdersV2RealtimeController",
        "OrdersV2WarehousemanReceiptController",
        "OrdersV2WorkforceController",
    ];

    [Fact]
    public void Api_host_does_not_contain_orders_v2_controllers_after_migration()
    {
        var apiAssembly = typeof(Program).Assembly;
        var hostForbiddenTypeNames = new[]
        {
            "OrdersV2OrdersController",
            "OrdersV2ActorsController",
            "OrdersV2WorkforceController",
            "OrdersV2DocumentsController",
            "OrdersV2PlanningController",
        };

        foreach (var typeName in hostForbiddenTypeNames)
        {
            var found = apiAssembly.GetTypes().Any(t => string.Equals(t.Name, typeName, StringComparison.Ordinal));
            Assert.False(found, $"Host should not contain '{typeName}' after Orders API migration.");
        }
    }

    [Fact]
    public void OrdersV2_controllers_do_not_inject_DbContext_into_actions()
    {
        var controllerTypes = OrdersV2ControllerTypes();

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
                    parameter => parameter.ParameterType.FullName?.Contains("OrdersV2Orchestrator", StringComparison.Ordinal) == true);

                Assert.DoesNotContain(
                    action.GetParameters(),
                    parameter => parameter.ParameterType == typeof(RemodulDbContext));
            }
        }
    }

    [Fact]
    public void OrdersV2_controllers_do_not_use_legacy_base_controller()
    {
        var controllerTypes = OrdersV2ControllerTypes();

        foreach (var controllerType in controllerTypes)
            Assert.NotEqual("OrdersV2ControllerBase", controllerType.BaseType?.Name);
    }

    [Fact]
    public void OrdersV2_old_god_controller_is_removed()
    {
        var apiAssembly = typeof(Remodul.Orders.Api.OrdersApiRegistration).Assembly;

        var found = apiAssembly.GetTypes()
            .Any(t => string.Equals(t.Name, "OrdersV2OrdersController", StringComparison.Ordinal));

        Assert.False(found, "OrdersV2OrdersController must be split into flow-specific Orders V2 controllers.");
    }

    [Fact]
    public void OrdersV2_expected_flow_controllers_exist()
    {
        var controllerNames = OrdersV2ControllerTypes()
            .Select(t => t.Name)
            .ToHashSet(StringComparer.Ordinal);

        var missing = ExpectedOrdersV2ControllerNames
            .Where(expected => !controllerNames.Contains(expected))
            .ToList();

        Assert.True(
            missing.Count == 0,
            $"Expected Orders V2 flow controllers are missing:{Environment.NewLine}{string.Join(Environment.NewLine, missing)}");
    }

    [Fact]
    public void OrdersV2_api_controllers_stay_below_readability_threshold()
    {
        var apiRoot = Path.Combine(
            FindRepositoryRoot(),
            "backend",
            "src",
            "Remodul.Orders.Api");

        var violations = OrdersV2ControllerTypes()
            .Select(t => new
            {
                Type = t,
                Path = Path.Combine(apiRoot, $"{t.Name}.cs"),
            })
            .Where(x => File.Exists(x.Path))
            .Select(x => new
            {
                x.Type,
                x.Path,
                Lines = File.ReadAllLines(x.Path).Length,
            })
            .Where(x => x.Lines > 500)
            .Select(x => $"{Path.GetRelativePath(FindRepositoryRoot(), x.Path)}: {x.Lines} lines")
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Orders V2 API controllers must stay <= 500 lines:{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void OrdersV2_controllers_do_not_inject_core_authorization_service_directly()
    {
        var violations = new List<string>();

        foreach (var controllerType in OrdersV2ControllerTypes())
        {
            foreach (var ctor in controllerType.GetConstructors())
            {
                foreach (var parameter in ctor.GetParameters())
                {
                    if (parameter.ParameterType == typeof(IOrdersCoreAuthorizationService))
                        violations.Add($"{controllerType.Name}({parameter.Name})");
                }
            }
        }

        Assert.True(
            violations.Count == 0,
            $"Orders V2 controllers must resolve actors through the API helper, not inject IOrdersCoreAuthorizationService directly:{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void OrdersV2_document_upload_actions_have_transport_size_limits()
    {
        var controllerType = OrdersV2ControllerTypes().Single(t => t.Name == "OrdersV2DocumentsController");
        var uploadActionNames = new Dictionary<string, long>(StringComparer.Ordinal)
        {
            ["UploadSignedModernizationProtocol"] = ModernizationProtocolVocabulary.MaxSignedPackageBytes,
            ["ConfirmCoordinatorCroGas"] = Remodul.Orders.Application.UseCases.Documents.OrdersDocumentUploadLimits.MaxFileBytes,
            ["UploadTechnicalPdf"] = Remodul.Orders.Application.UseCases.Documents.OrdersDocumentUploadLimits.MaxFileBytes,
        };

        var violations = uploadActionNames
            .Select(action => new
            {
                Name = action.Key,
                ExpectedLimit = action.Value,
                Method = controllerType.GetMethod(action.Key),
            })
            .Where(x => x.Method is null
                || x.Method.GetCustomAttribute<RequestSizeLimitAttribute>() is null
                || x.Method.GetCustomAttribute<RequestFormLimitsAttribute>()?.MultipartBodyLengthLimit != x.ExpectedLimit)
            .Select(x => x.Name)
            .ToList();

        Assert.True(
            violations.Count == 0,
            $"Orders V2 document upload actions must reject oversized multipart bodies at the ASP.NET transport/form boundary before Request.ReadFormAsync:{Environment.NewLine}{string.Join(Environment.NewLine, violations)}");
    }

    [Fact]
    public void OrdersV2_legacy_types_are_removed_from_api_layer()
    {
        var apiAssembly = typeof(Program).Assembly;
        var legacyTypeNames = new[]
        {
            "OrdersV2ControllerBase",
            "OrdersV2FacadeRequest",
            "OrdersV2FacadeRequestHandler",
            "OrdersV2Orchestrator",
            "IOrdersV2Facade",
            "OrdersV2Facade",
            "OrdersCoreGateway",
            "OrdersPlanningNotificationsGateway",
            "OrdersV2ActorResolver",
        };

        foreach (var legacyTypeName in legacyTypeNames)
        {
            var found = apiAssembly.GetTypes().Any(t => string.Equals(t.Name, legacyTypeName, StringComparison.Ordinal));
            Assert.False(found, $"Legacy type '{legacyTypeName}' should not exist in Remodul.Api assembly.");
        }
    }

    [Fact]
    public void OrdersV2_runtime_persistence_and_entities_are_not_in_api_layer()
    {
        var apiAssembly = typeof(Program).Assembly;
        var legacyTypeNames = new[]
        {
            "OrdersRepository",
            "OrdersOperations",
            "OrdersModuleRegistration",
            "EfExecutorCompanyReadRepository",
            "EfOrderDateAvailabilityAccessRepository",
            "OrderV2ActorProfileEntity",
            "OrderV2OrderEntity",
            "OrderV2ExceptionDecisionEntity",
            "OrderV2SubcontractorEntity",
            "OrderV2WorkerEntity",
            "OrderV2SubcontractorAssignmentEntity",
            "OrderV2HistoryEntryEntity",
        };

        foreach (var legacyTypeName in legacyTypeNames)
        {
            var found = apiAssembly.GetTypes().Any(t => string.Equals(t.Name, legacyTypeName, StringComparison.Ordinal));
            Assert.False(found, $"Orders type '{legacyTypeName}' should be owned by Remodul.Orders.Infrastructure, not Remodul.Api.");
        }
    }

    private static IReadOnlyList<Type> OrdersV2ControllerTypes()
    {
        var apiAssembly = typeof(Remodul.Orders.Api.OrdersApiRegistration).Assembly;
        return apiAssembly.GetTypes()
            .Where(t => typeof(ControllerBase).IsAssignableFrom(t))
            .Where(t => t.Name.StartsWith("OrdersV2", StringComparison.Ordinal))
            .Where(t => t.Name.EndsWith("Controller", StringComparison.Ordinal))
            .OrderBy(t => t.Name, StringComparer.Ordinal)
            .ToList();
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
