using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Foreman_orders_list_returns_all_same_day_assignments_with_assigned_at_and_sorted_by_execution_then_assignment()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var foremanToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var foremanClient = CreateAuthedClient(foremanToken);

        var firstSameDay = await CreateReadyAssignedForemanListOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Mobilna 10",
            "SAP-FOREMAN-LIST-01",
            "2026-03-06");
        var secondSameDay = await CreateReadyAssignedForemanListOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Mobilna 11",
            "SAP-FOREMAN-LIST-02",
            "2026-03-06");
        var nextDay = await CreateReadyAssignedForemanListOrder(
            seeded,
            specialistClient,
            coordinatorClient,
            "Warszawa, ul. Mobilna 12",
            "SAP-FOREMAN-LIST-03",
            "2026-03-07");

        await SetForemanListOrderingTimestamps(
            firstSameDay.OrderId,
            DateTimeOffset.Parse("2026-03-01T10:00:00Z"),
            DateTimeOffset.Parse("2026-03-01T08:00:00Z"));
        await SetForemanListOrderingTimestamps(
            secondSameDay.OrderId,
            DateTimeOffset.Parse("2026-03-01T09:00:00Z"),
            DateTimeOffset.Parse("2026-03-01T09:00:00Z"));
        await SetForemanListOrderingTimestamps(
            nextDay.OrderId,
            DateTimeOffset.Parse("2026-03-01T07:00:00Z"),
            DateTimeOffset.Parse("2026-03-01T07:30:00Z"));

        var response = await foremanClient.GetAsync("/api/orders-v2/orders");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var rows = await response.Content.ReadFromJsonAsync<List<ForemanOrdersListProjectionResponse>>();
        Assert.NotNull(rows);
        Assert.Equal(
            [firstSameDay.OrderId, secondSameDay.OrderId, nextDay.OrderId],
            rows.Select(row => row.OrderId).ToArray());

        Assert.All(rows, row => Assert.False(string.IsNullOrWhiteSpace(row.AssignedAt)));
        Assert.Equal("2026-03-06", rows[0].ExecutionDate);
        Assert.Equal("2026-03-06", rows[1].ExecutionDate);
        Assert.Equal("2026-03-07", rows[2].ExecutionDate);
        Assert.Equal(DateTimeOffset.Parse("2026-03-01T08:00:00Z"), DateTimeOffset.Parse(rows[0].AssignedAt!));
        Assert.Equal(DateTimeOffset.Parse("2026-03-01T09:00:00Z"), DateTimeOffset.Parse(rows[1].AssignedAt!));
        Assert.Equal(DateTimeOffset.Parse("2026-03-01T07:30:00Z"), DateTimeOffset.Parse(rows[2].AssignedAt!));
    }

    private async Task<OrderV2StateResponse> CreateReadyAssignedForemanListOrder(
        SeededOrdersV2Fixture seeded,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        string location,
        string sapNumber,
        string executionDate)
    {
        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location,
            sapNumber,
            executionDate,
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitResponse = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData",
            content: null);
        Assert.Equal(HttpStatusCode.OK, submitResponse.StatusCode);

        var updateStageResponse = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                activityDescription = "Likwidacja",
                keysLocation = "U ochrony",
                oldTechnologyPdf = "https://example.test/old.pdf",
                newTechnologyPdf = "https://example.test/new.pdf",
                workGuidelines = "Maska FFP2",
                copperInstallationScope = "Czesciowy demontaz pionu",
                aggregatesLocation = "Dach, wysokosc ok. 4m",
                crewWorkLimitations = "Praca tylko 08:00-16:00",
                itemsToTake = "Rury miedziane",
                itemsToWarehouse = "Agregat 1x",
                additionalInformation = "Na miejscu bedzie kierownik lokalu",
            });
        Assert.Equal(HttpStatusCode.OK, updateStageResponse.StatusCode);

        var markReadyResponse = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h",
            content: null);
        Assert.Equal(HttpStatusCode.OK, markReadyResponse.StatusCode);

        var assignResponse = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment",
            new
            {
                subcontractorId = seeded.SubcontractorId,
            });
        Assert.Equal(HttpStatusCode.OK, assignResponse.StatusCode);

        return created;
    }

    private async Task SetForemanListOrderingTimestamps(Guid orderId, DateTimeOffset createdAt, DateTimeOffset assignedAt)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == orderId);
        order.CreatedAt = createdAt;

        var subcontractorAssignment = await db.Set<OrderV2SubcontractorAssignmentEntity>()
            .SingleAsync(x => x.OrderId == orderId);
        subcontractorAssignment.AssignedAt = assignedAt;

        var mobileAssignment = await db.Set<OrderV2MobileAssignmentEntity>()
            .SingleAsync(x => x.OrderId == orderId && x.AssignmentType == "Subcontractor");
        mobileAssignment.AssignedAt = assignedAt;

        await db.SaveChangesAsync();
    }

    private sealed record ForemanOrdersListProjectionResponse(
        Guid OrderId,
        string OrderNumber,
        string CreatedAt,
        string ExecutionDate,
        string Location,
        string BusinessStatus,
        string? AssignedAt,
        string? ForemanWorkflowStatus = null);
}
