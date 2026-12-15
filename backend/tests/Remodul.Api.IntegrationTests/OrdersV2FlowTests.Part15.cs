using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Orders_v2_list_returns_field_error_for_unsupported_status_filter()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var response = await specialistClient.GetAsync("/api/orders-v2/orders?status=NotARealStatus");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors!, x => x.Field == "status");
    }
}
