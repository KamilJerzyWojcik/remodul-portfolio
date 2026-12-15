using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Iam.Application.Admin;
using Remodul.Iam.Application.Auth;
using Remodul.Iam.Application.Contractor;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Application.Seed;
using Remodul.Iam.Application.TestSupport;
using Remodul.Iam.Infrastructure.TestSupport;

namespace Remodul.Iam.Infrastructure;

public static class IamModuleRegistration
{
    public static IServiceCollection AddIamModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<IAccountRepository, EfAccountRepository>();
        services.AddScoped<IContractorCompanyProfileRepository, EfContractorCompanyProfileRepository>();
        services.AddScoped<IOrdersAccountProvisioningPort, ProvisionOrdersAccount>();
        services.AddScoped<IIamAccountReadPort, EfIamAccountReadPort>();
        services.AddScoped<IIamAccountContextReadPort, EfIamAccountContextReadPort>();
        services.AddScoped<IIamContractorBrandingReadPort, EfContractorCompanyProfileRepository>();
        services.AddScoped<IIamOrdersAccountManagementPort, EfIamOrdersAccountManagementPort>();
        services.AddScoped<IBrowserSessionStore, EfBrowserSessionStore>();
        services.AddSingleton<IPasswordHasher, AspNetPasswordHasher>();
        services.AddSingleton<IPasswordGenerator, SecurePasswordGenerator>();

        services.AddScoped<CreateAccount>();
        services.AddScoped<ResetPassword>();
        services.AddScoped<DeactivateAccount>();
        services.AddScoped<ListAccounts>();
        services.AddScoped<ProvisionOrdersAccount>();
        services.AddScoped<Login>();
        services.AddScoped<ResolveAuthContext>();
        services.AddScoped<CreateBrowserSession>();
        services.AddScoped<RefreshBrowserSessionCsrf>();
        services.AddScoped<RevokeBrowserSession>();
        services.AddScoped<GetContractorCompanyProfile>();
        services.AddScoped<UpdateContractorCompanyProfile>();
        services.AddScoped<UploadContractorCompanyLogo>();
        services.AddScoped<RemoveContractorCompanyLogo>();
        services.AddScoped<SeedAdmin>();

        return services;
    }

    public static IServiceCollection AddIamTestSupport(this IServiceCollection services)
    {
        services.AddScoped<IIamTestSeedPort, IamTestSeedPort>();
        return services;
    }
}
