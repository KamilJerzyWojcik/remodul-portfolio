using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Collaboration.Infrastructure;
using Remodul.Iam.Infrastructure;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Collaboration.Domain;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Api.IntegrationTests;


public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Cancel_order_after_72h_threshold_applies_penalty_event_and_cancel_status()
    {
        await ResetTestState();
        await SetClock("2026-03-13");
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Bydgoszcz, ul. Kara 72h 5",
            sapNumber = "SAP-CANCEL-PENALTY-1",
            executionDate = "2026-03-15",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var cancel = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CancelOrder", content: null);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

        var details = await specialistClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(details);
        Assert.Equal("Odwolane", details.BusinessStatus);

        var historyResponse = await specialistClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/history");
        Assert.Equal(HttpStatusCode.OK, historyResponse.StatusCode);
        var history = await historyResponse.Content.ReadFromJsonAsync<List<OrderV2HistoryItemResponse>>();
        Assert.NotNull(history);
        Assert.Contains(history, x => x.EventType == "Penalty72hApplied");
        Assert.Contains(history, x => x.EventType == "OrderCancelled");
    }


    [Fact]
    public async Task Specialist_order_date_availability_returns_disabled_days_based_on_active_contract_lead_time()
    {
        await ResetTestState();
        await SetClock("2026-02-20");
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 10);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var availabilityResponse = await specialistClient.GetAsync(
            $"/api/orders-v2/order-date-availability?executorCompanyId={seeded.ContractorTenantId}&from=2026-02-20&to=2026-03-05");

        Assert.Equal(HttpStatusCode.OK, availabilityResponse.StatusCode);
        var availability = await availabilityResponse.Content.ReadFromJsonAsync<OrderV2DateAvailabilityResponse>();
        Assert.NotNull(availability);
        Assert.Equal("2026-02-20", availability.CurrentDate);
        Assert.Contains("2026-02-27", availability.DisabledDates);
        Assert.Contains("2026-03-01", availability.DisabledDates);
        Assert.DoesNotContain("2026-03-02", availability.DisabledDates);
        Assert.Equal("2026-03-02", availability.SuggestedDate);
    }


    [Fact]
    public async Task Specialist_order_date_availability_requires_active_contract()
    {
        await ResetTestState();
        await SetClock("2026-02-20");
        var seeded = await SeedOrdersV2Fixture();
        await DisableActiveContract(seeded);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var availabilityResponse = await specialistClient.GetAsync(
            $"/api/orders-v2/order-date-availability?executorCompanyId={seeded.ContractorTenantId}&from=2026-02-20&to=2026-03-05");

        Assert.Equal(HttpStatusCode.BadRequest, availabilityResponse.StatusCode);
        var error = await availabilityResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(error);
        Assert.Equal("VALIDATION_ACTIVE_CONTRACT_REQUIRED", error.Code);
    }



    [Fact]
    public async Task Coordinator_order_date_availability_is_forbidden()
    {
        await ResetTestState();
        await SetClock("2026-02-20");
        var seeded = await SeedOrdersV2Fixture();

        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var response = await coordinatorClient.GetAsync(
            $"/api/orders-v2/order-date-availability?executorCompanyId={seeded.ContractorTenantId}&from=2026-02-20&to=2026-03-05");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var error = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(error);
        Assert.Equal("PERMISSION_DENIED", error.Code);
    }

    [Fact]
    public async Task Specialist_create_order_for_date_before_contract_lead_time_sets_exception_mode_without_justification()
    {
        await ResetTestState();
        await SetClock("2026-02-20");
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 10);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Kontraktowa 2",
            sapNumber = "SAP-CONTRACT-DATE-1",
            executionDate = "2026-02-28",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var payload = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(payload);
        Assert.True(payload.ExceptionMode);
        Assert.True(payload.AwaitingExceptionDecision);
    }


    [Fact]
    public async Task Specialist_create_order_for_date_at_contract_lead_time_keeps_exception_mode_disabled()
    {
        await ResetTestState();
        await SetClock("2026-02-20");
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 10);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Kontraktowa 3",
            sapNumber = "SAP-CONTRACT-DATE-2",
            executionDate = "2026-03-02",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var payload = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(payload);
        Assert.False(payload.ExceptionMode);
        Assert.False(payload.AwaitingExceptionDecision);
    }


    [Fact]
    public async Task Specialist_create_order_requires_active_contract()
    {
        await ResetTestState();
        await SetClock("2026-02-20");
        var seeded = await SeedOrdersV2Fixture();
        await DisableActiveContract(seeded);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Kontraktowa 5",
            sapNumber = "SAP-CONTRACT-REQUIRED",
            executionDate = "2026-03-02",
        });

        Assert.Equal(HttpStatusCode.BadRequest, createResponse.StatusCode);
        var payload = await createResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_ACTIVE_CONTRACT_REQUIRED", payload.Code);
    }


    [Fact]
    public async Task Specialist_create_order_rejects_execution_date_in_the_past()
    {
        await ResetTestState();
        await SetClock("2026-02-20");
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Kontraktowa 4",
            sapNumber = "SAP-CONTRACT-DATE-PAST",
            executionDate = "2026-02-19",
        });

        Assert.Equal(HttpStatusCode.BadRequest, createResponse.StatusCode);
        var payload = await createResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_EXECUTION_DATE_NOT_ALLOWED", payload.Code);
    }


    [Fact]
    public async Task Order_timeline_returns_descending_events_for_large_history()
    {
        await ResetTestState();
        await SetClock("2026-03-13");
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 2);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Torun, ul. Historia 4",
            sapNumber = "SAP-HISTORY-1",
            executionDate = "2026-03-17",
        });

        var createBody = await createResponse.Content.ReadAsStringAsync();
        Assert.True(createResponse.StatusCode == HttpStatusCode.Created, createBody);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var baseTime = DateTimeOffset.UtcNow.AddHours(-3);
            for (var idx = 0; idx < 180; idx++)
            {
                AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
                {
                    Id = Guid.NewGuid(),
                    OrderId = created.OrderId,
                    OccurredAt = baseTime.AddSeconds(idx),
                    EventType = $"SyntheticTimelineEvent-{idx:D3}",
                    ActorRole = "Koordynator",
                    ActorAccountId = null,
                    PayloadJson = null,
                });
            }

            await db.SaveChangesAsync();
        }

        var timelineResponse = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/history");
        Assert.Equal(HttpStatusCode.OK, timelineResponse.StatusCode);
        var timelineJson = await timelineResponse.Content.ReadFromJsonAsync<JsonArray>();
        Assert.NotNull(timelineJson);
        var firstTimelineNode = timelineJson.FirstOrDefault();
        Assert.NotNull(firstTimelineNode);
        var firstTimelineEntry = Assert.IsType<JsonObject>(firstTimelineNode);
        Assert.True(firstTimelineEntry.ContainsKey("historyEntryId"));
        Assert.False(firstTimelineEntry.ContainsKey("id"));

        var timeline = timelineJson.Deserialize<List<OrderV2HistoryItemResponse>>(
            new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(timeline);
        Assert.True(timeline.Count >= 180);

        for (var idx = 1; idx < timeline.Count; idx++)
        {
            var previous = DateTimeOffset.Parse(timeline[idx - 1].OccurredAt);
            var current = DateTimeOffset.Parse(timeline[idx].OccurredAt);
            Assert.True(previous >= current, "Timeline entries should be sorted descending by OccurredAt.");
        }
    }


}


