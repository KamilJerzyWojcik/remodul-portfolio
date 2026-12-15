using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Orders_v2_partner_create_returns_field_errors_for_invalid_email_phone_and_password_policy()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var response = await specialistClient.PostAsJsonAsync("/api/orders-v2/partners", new
        {
            firstName = new string('A', 121),
            lastName = "Partner",
            phone = "bad-phone",
            email = "not-an-email",
            password = "123",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "firstName");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "phone");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "email");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "password");
    }

    [Fact]
    public async Task Orders_v2_worker_create_returns_field_errors_for_invalid_email_and_phone()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var response = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = new string('N', 121),
            phone = "bad-phone",
            email = "not-an-email",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "lastName");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "phone");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "email");
    }

    [Fact]
    public async Task Orders_v2_specialist_create_returns_field_errors_for_invalid_login_and_password_policy()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var clientOwnerToken = await Login(seeded.ClientOwnerLogin, "HASLO1");
        using var clientOwnerClient = CreateAuthedClient(clientOwnerToken);

        var response = await clientOwnerClient.PostAsJsonAsync("/api/orders-v2/specialists", new
        {
            firstName = new string('D', 121),
            lastName = "",
            phone = "bad phone",
            email = "bad login",
            password = "123",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "firstName");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "lastName");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "phone");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "email");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "password");
    }

    [Fact]
    public async Task Orders_v2_coordinator_create_returns_field_errors_for_invalid_login_and_password_policy()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var contractorOwnerToken = await Login(seeded.ContractorOwnerLogin, "HASLO3");
        using var contractorOwnerClient = CreateAuthedClient(contractorOwnerToken);

        var response = await contractorOwnerClient.PostAsJsonAsync("/api/orders-v2/coordinators", new
        {
            firstName = new string('D', 121),
            lastName = "",
            phone = "bad phone",
            email = "bad login",
            password = "123",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "firstName");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "lastName");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "phone");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "email");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "password");
    }

    [Fact]
    public async Task Orders_v2_order_create_returns_field_errors_for_invalid_type_and_oversized_strings()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var response = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "BadType",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = new string('L', 301),
            sapNumber = new string('S', 101),
            executionDate = "2026-03-10",
            exceptionMode = true,
            exceptionJustification = new string('J', 2001),
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "orderType");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "location");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "sapNumber");
        Assert.Contains(payload.FieldErrors!, x => x.Field == "exceptionJustification");
    }
}
