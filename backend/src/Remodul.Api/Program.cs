using System.Linq;
using System.Text;
using System.Threading.RateLimiting;
using MediatR;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Api.TestSupport;
using Remodul.Orders.Infrastructure.Time;
using Remodul.Collaboration.Api;
using Remodul.Collaboration.Infrastructure;
using Remodul.Collaboration.Application.Ports;
using Remodul.Directories.Api;
using Remodul.Directories.Infrastructure;
using Remodul.Directories.Application.Ports;
using Remodul.Iam.Api;
using Remodul.Iam.Api.Support;
using Remodul.Iam.Infrastructure;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Application.Seed;
using Remodul.Notifications.Api;
using Remodul.Notifications.Infrastructure;
using Remodul.Orders.Api;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Infrastructure.Documents;
using Remodul.Orders.Infrastructure.Persistence;

var builder = WebApplication.CreateBuilder(args);
const string defaultWorkDocumentationStorageRoot = @"C:\RemodulFiles";

builder.Services.AddOpenApi();
var mvcBuilder = builder.Services.AddControllers();
builder.Services.Configure<ApiBehaviorOptions>(options =>
{
    options.InvalidModelStateResponseFactory = context =>
    {
        var modelErrors = context.ModelState
            .SelectMany(item => item.Value?.Errors ?? [])
            .ToArray();
        if (modelErrors.Any(IsPayloadTooLargeModelStateError))
        {
            return new JsonResult(new ApiErrorResponse(
                Code: "PAYLOAD_TOO_LARGE",
                Message: "PAYLOAD_TOO_LARGE",
                FieldErrors: []))
            {
                StatusCode = StatusCodes.Status413PayloadTooLarge,
            };
        }

        var fieldErrors = context.ModelState
            .Where(item => item.Value?.Errors.Count > 0)
            .Select(item => new ApiFieldError(
                string.IsNullOrWhiteSpace(item.Key) ? "$" : item.Key,
                "Invalid value."))
            .ToArray();

        return new JsonResult(new ApiErrorResponse(
            Code: "VALIDATION_INVALID_PAYLOAD",
            Message: "VALIDATION_INVALID_PAYLOAD",
            FieldErrors: fieldErrors))
        {
            StatusCode = StatusCodes.Status400BadRequest,
        };
    };
});
mvcBuilder
    .AddIamApi()
    .AddCollaborationApi()
    .AddDirectoriesApi()
    .AddNotificationsApi()
    .AddOrdersApi();
builder.Services.AddSignalR();
var dataProtection = builder.Services
    .AddDataProtection()
    .SetApplicationName("Remodul");
var dataProtectionKeysPath = builder.Configuration["DataProtection:KeysPath"];
if (!string.IsNullOrWhiteSpace(dataProtectionKeysPath))
{
    dataProtection.PersistKeysToFileSystem(new DirectoryInfo(dataProtectionKeysPath));
}

builder.Services.AddDbContext<RemodulDbContext>(options =>
{
    options.UseNpgsql(builder.Configuration.GetConnectionString("Default"));
});
builder.Services.AddHttpsRedirection(options =>
{
    options.HttpsPort = 443;
    options.RedirectStatusCode = StatusCodes.Status307TemporaryRedirect;
});
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 1;
    // repo-owned-forwarded-headers-trust-boundary: Cloud Run terminates public TLS before ASP.NET; direct app ingress is constrained by the deployment runtime.
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

var corsAllowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins")
    .Get<string[]>()?
    .Where(origin => !string.IsNullOrWhiteSpace(origin))
    .ToArray()
    ?? ["http://localhost:5173"];
var isLocalCorsByDefault =
    builder.Environment.IsDevelopment()
    || builder.Environment.IsEnvironment("Test")
    || builder.Environment.IsEnvironment("E2E");

builder.Services.AddCors(options =>
{
    options.AddPolicy("frontend", policy =>
    {
        if (isLocalCorsByDefault)
        {
            policy.SetIsOriginAllowed(origin =>
            {
                if (corsAllowedOrigins.Contains(origin, StringComparer.OrdinalIgnoreCase))
                    return true;

                if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri))
                    return false;

                return uri.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase)
                    || uri.Host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase)
                    || uri.Host.Equals("::1", StringComparison.OrdinalIgnoreCase);
            });
        }
        else
        {
            policy.WithOrigins(corsAllowedOrigins);
        }

        policy
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials()
            .WithExposedHeaders("Content-Disposition");
    });
});

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<WarsawOrdersClock>();
builder.Services.AddSingleton<TestClock>();
builder.Services.AddSingleton<ILoginAttemptGuard, InMemoryLoginAttemptGuard>();
var loginRateLimitPermit = builder.Environment.IsEnvironment("E2E") ? 1000 : 100;
var webPushSubscriptionWritePermit = builder.Environment.IsEnvironment("E2E") ? 1000 : 30;
var uploadConcurrencyPermit = builder.Environment.IsEnvironment("E2E") ? 12 : 4;
var allowTestRateLimitPartitionOverride = builder.Environment.IsEnvironment("Test");
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/json; charset=utf-8";
        await context.HttpContext.Response.WriteAsync("{\"code\":\"RATE_LIMITED\"}", token);
    };
    options.AddPolicy("login-burst", httpContext =>
    {
        var partitionKey =
            allowTestRateLimitPartitionOverride
            && httpContext.Request.Headers.TryGetValue("X-Test-RateLimit-Key", out var testPartitionKey)
            && !string.IsNullOrWhiteSpace(testPartitionKey)
                ? testPartitionKey.ToString()
                : httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = loginRateLimitPermit,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true,
            });
    });
    options.AddPolicy("foreman-media-upload", httpContext =>
    {
        var partitionKey = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetConcurrencyLimiter(
            partitionKey,
            _ => new ConcurrencyLimiterOptions
            {
                PermitLimit = uploadConcurrencyPermit,
                QueueLimit = 0,
            });
    });
    options.AddPolicy("web-push-subscription-write", httpContext =>
    {
        var partitionKey =
            allowTestRateLimitPartitionOverride
            && httpContext.Request.Headers.TryGetValue("X-Test-RateLimit-Key", out var testPartitionKey)
            && !string.IsNullOrWhiteSpace(testPartitionKey)
                ? testPartitionKey.ToString()
                : httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = webPushSubscriptionWritePermit,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true,
            });
    });
});

var isTestOrE2EEnvironment =
    builder.Environment.IsEnvironment("Test")
    || builder.Environment.IsEnvironment("E2E");
var isTestApiEnabled = TestApiAccessPolicy.IsEnabled(builder.Configuration, builder.Environment);
var allowClockOverride =
    builder.Configuration.GetValue<bool?>("Testing:AllowClockOverride")
    ?? isTestOrE2EEnvironment;

builder.Services.AddScoped<DbContext>(sp => sp.GetRequiredService<RemodulDbContext>());
builder.Services.AddIamModule(builder.Configuration);
builder.Services.AddCollaborationModule();
builder.Services.AddDirectoriesModule();
builder.Services.AddNotificationsModule(builder.Configuration, builder.Environment);
builder.Services.AddOrdersModule(allowClockOverride, isTestOrE2EEnvironment);
builder.Services.AddOrdersRealtimeApi();
if (isTestApiEnabled)
{
    builder.Services.AddIamTestSupport();
    builder.Services.AddCollaborationTestSupport();
    builder.Services.AddDirectoriesTestSupport();
    builder.Services.AddOrdersTestSupport();
    builder.Services.AddScoped<ITestDatabaseResetter, TestDatabaseResetter>();
    builder.Services.AddScoped<ITestApiDataOrchestrator, TestApiDataOrchestrator>();
}
else
{
    builder.Services.AddScoped<ITestApiDataOrchestrator, DisabledTestApiDataOrchestrator>();
}

builder.Services.AddMediatR(cfg =>
{
    cfg.RegisterServicesFromAssemblyContaining<CreateOrderCommandHandler>();
});
builder.Services.AddScoped<IOrderDocumentStorage>(_ =>
{
    var configuredRoot = builder.Configuration["Storage:WorkDocumentationRoot"];
    var storageRoot = string.IsNullOrWhiteSpace(configuredRoot)
        ? defaultWorkDocumentationStorageRoot
        : configuredRoot.Trim();

    return new LocalOrderDocumentStorage(storageRoot);
});

builder.Services.AddAuthentication(options =>
    {
        options.DefaultScheme = BrowserSessionAuthenticationDefaults.Scheme;
        options.DefaultChallengeScheme = BrowserSessionAuthenticationDefaults.Scheme;
        options.DefaultForbidScheme = BrowserSessionAuthenticationDefaults.Scheme;
    })
    .AddScheme<AuthenticationSchemeOptions, BrowserSessionAuthenticationHandler>(
        BrowserSessionAuthenticationDefaults.Scheme,
        _ => { });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("AdminOnly", policy => policy.RequireRole("Admin"));
    options.AddPolicy("ClientOnly", policy => policy.RequireRole("Client"));
    options.AddPolicy("ContractorOnly", policy => policy.RequireRole("Contractor"));
    options.AddPolicy("CompanyOnly", policy => policy.RequireRole("Client", "Contractor"));
    options.FallbackPolicy = new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build();
});

var app = builder.Build();
var isTestEnvironment = app.Environment.IsEnvironment("Test") || app.Environment.IsEnvironment("E2E");
var enableFrontendCors = app.Configuration.GetValue<bool?>("Cors:EnableFrontendCors")
    ?? (app.Environment.IsDevelopment() || isTestEnvironment);
var allowUnsafeDefaultsInProduction = app.Configuration.GetValue<bool>("Security:AllowUnsafeDefaultsInProduction");
var shouldAutoSeedAdmin = app.Configuration.GetValue<bool?>("Seed:AutoSeedAdmin") ?? !app.Environment.IsProduction();
var skipDbMigrateOnStartup = app.Configuration.GetValue<bool>("E2E:SkipDbMigrateOnStartup");

ApiSecurityRules.ValidateSecurityConfiguration(
    app.Environment,
    allowUnsafeDefaultsInProduction,
    app.Configuration["AllowedHosts"]);

if (app.Environment.IsDevelopment() || app.Environment.IsEnvironment("E2E"))
{
    app.MapOpenApi().AllowAnonymous();
}

app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        return Task.CompletedTask;
    });

    await next();
});

if (!app.Environment.IsDevelopment() && !isTestEnvironment)
{
    app.UseForwardedHeaders();
    app.UseHsts();
    app.UseHttpsRedirection();
}

if (enableFrontendCors)
{
    app.UseCors("frontend");
}

app.UseRateLimiter();
app.UseAuthentication();
app.UseBrowserCsrfProtection();
app.UseAuthorization();
app.Use(async (context, next) =>
{
    var originalBody = context.Response.Body;
    await using var buffer = new MemoryStream();
    context.Response.Body = buffer;

    try
    {
        await next();

        context.Response.Body = originalBody;
        var responseBytes = buffer.ToArray();
        var contentType = context.Response.ContentType;

        if (responseBytes.Length > 0
            && contentType is not null
            && contentType.StartsWith("application/json", StringComparison.OrdinalIgnoreCase))
        {
            var body = Encoding.UTF8.GetString(responseBytes);
            if (ApiErrorRules.TryNormalizeApiErrorBody(context.Response.StatusCode, body, out var normalized))
            {
                var normalizedBytes = Encoding.UTF8.GetBytes(normalized);
                context.Response.ContentType = "application/json; charset=utf-8";
                context.Response.ContentLength = normalizedBytes.Length;
                await originalBody.WriteAsync(normalizedBytes, 0, normalizedBytes.Length, context.RequestAborted);
                return;
            }
        }

        if (responseBytes.Length == 0)
        {
            return;
        }

        context.Response.ContentLength = responseBytes.Length;
        await originalBody.WriteAsync(responseBytes, 0, responseBytes.Length, context.RequestAborted);
    }
    finally
    {
        context.Response.Body = originalBody;
    }
});

app.MapGet("/health", () => Results.Ok(new { status = "ok" }))
    .WithName("Health")
    .AllowAnonymous();

app.MapHub<OrdersRealtimeHub>("/hubs/orders-v2");
app.MapControllers();

await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
    if (!skipDbMigrateOnStartup)
    {
        await db.Database.MigrateAsync();
    }

    if (shouldAutoSeedAdmin)
    {
        var seedAdmin = scope.ServiceProvider.GetRequiredService<SeedAdmin>();
        var adminLogin = builder.Configuration["Seed:AdminLogin"] ?? "admin";
        var adminPassword = builder.Configuration["Seed:AdminPassword"] ?? throw new InvalidOperationException("Set Seed__AdminPassword before seeding an administrator.");
        var adminCompanyName = builder.Configuration["Seed:AdminCompanyName"] ?? "Admin";

        await seedAdmin.Handle(new SeedAdminCommand(adminCompanyName, adminLogin, adminPassword), CancellationToken.None);
    }
}

app.Run();

static bool IsPayloadTooLargeModelStateError(ModelError error)
{
    return IsPayloadTooLargeText(error.ErrorMessage)
        || IsPayloadTooLargeText(error.Exception?.Message);
}

static bool IsPayloadTooLargeText(string? text)
{
    if (string.IsNullOrWhiteSpace(text))
        return false;

    return text.Contains("too large", StringComparison.OrdinalIgnoreCase)
        || text.Contains("Multipart body length limit", StringComparison.OrdinalIgnoreCase);
}

// Exposed for WebApplicationFactory in integration tests.
public partial class Program { }
