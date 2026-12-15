using System.Net;
using System.Net.Http.Json;
using System.Text;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Orders_document_mutations_deny_cross_tenant_actor_before_reading_upload_body()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = CreateAuthedClient(await Login(seeded.SpecialistLogin, "HASLO2"));
        using var outsiderSpecialistClient = CreateAuthedClient(await Login(seeded.OutsiderSpecialistLogin, "HASLO11"));

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. ZAP Scope 1",
            sapNumber = $"SAP-ZAP-{Guid.NewGuid():N}"[..20],
            executionDate = "2026-04-03",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var endpoints = new[]
        {
            $"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/upload-signed",
            $"/api/orders-v2/orders/{created.OrderId}/technical-evidence/additional-files",
            $"/api/orders-v2/orders/{created.OrderId}/technical-evidence/aggregates-location",
            $"/api/orders-v2/orders/{created.OrderId}/technical-pdf/old",
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/cro-gas/confirm",
        };

        foreach (var endpoint in endpoints)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint)
            {
                Content = new StringContent("not-multipart", Encoding.UTF8, "application/json"),
            };

            var response = await outsiderSpecialistClient.SendAsync(request);
            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        }
    }

    [Fact]
    public async Task Modernization_protocol_oversized_multipart_returns_payload_too_large()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = CreateAuthedClient(await Login(seeded.SpecialistLogin, "HASLO2"));
        using var partnerClient = CreateAuthedClient(await Login(seeded.PartnerLogin, "HASLO-PARTNER"));

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. ZAP Upload Limit 1",
            sapNumber = $"SAP-ZAP-{Guid.NewGuid():N}"[..20],
            executionDate = "2026-04-03",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        using var form = new MultipartFormDataContent();
        var oversizedBytes = new byte[(16 * 1024 * 1024) + 1];
        using var file = new ByteArrayContent(oversizedBytes);
        file.Headers.ContentType = new("application/pdf");
        form.Add(file, "file", "oversized-signed-protocol.pdf");

        var response = await partnerClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/modernization-protocol/upload-signed",
            form);
        var body = await response.Content.ReadAsStringAsync();

        Assert.True(
            response.StatusCode == HttpStatusCode.RequestEntityTooLarge,
            $"Expected 413 but got {(int)response.StatusCode}: {body}");
        Assert.Contains("PAYLOAD_TOO_LARGE", body);
        Assert.DoesNotContain("Remodul.", body);
        Assert.DoesNotContain("System.", body);
        Assert.DoesNotContain("traceId", body);
    }
}
