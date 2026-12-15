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
    public async Task Subcontractor_order_worker_endpoints_cover_assignment_scope_not_found_and_permission_denied()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. WorkerScope 12",
            sapNumber = "SAP-WORKER-SCOPE-1",
            executionDate = "2026-03-15",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var beforeAssignGet = await subcontractorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/workers");
        Assert.Equal(HttpStatusCode.Forbidden, beforeAssignGet.StatusCode);
        var beforeAssignGetPayload = await beforeAssignGet.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(beforeAssignGetPayload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", beforeAssignGetPayload.Code);

        var beforeAssignPost = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/workers",
            new
            {
                firstName = "Before",
                lastName = "Assign",
                phone = "+48 701 300 300",
                email = $"before_assign_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.Forbidden, beforeAssignPost.StatusCode);
        var beforeAssignPostPayload = await beforeAssignPost.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(beforeAssignPostPayload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", beforeAssignPostPayload.Code);

        var assign = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment",
            new { subcontractorId = seeded.SubcontractorId });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var createOrderWorker = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/workers",
            new
            {
                firstName = "After",
                lastName = "Assign",
                phone = "+48 701 300 301",
                email = $"after_assign_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.Created, createOrderWorker.StatusCode);
        var createdOrderWorker = await createOrderWorker.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(createdOrderWorker);

        var listOrderWorkers = await subcontractorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/workers");
        Assert.Equal(HttpStatusCode.OK, listOrderWorkers.StatusCode);
        var listedOrderWorkers = await listOrderWorkers.Content.ReadFromJsonAsync<List<OrderV2WorkerResponse>>();
        Assert.NotNull(listedOrderWorkers);
        Assert.Contains(listedOrderWorkers, x => x.WorkerId == createdOrderWorker.WorkerId);

        var orderWorkersNotFound = await subcontractorClient.GetAsync($"/api/orders-v2/orders/{Guid.NewGuid()}/workers");
        Assert.Equal(HttpStatusCode.NotFound, orderWorkersNotFound.StatusCode);
        var orderWorkersNotFoundPayload = await orderWorkersNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(orderWorkersNotFoundPayload);
        Assert.Equal("ORDER_NOT_FOUND", orderWorkersNotFoundPayload.Code);

        var createOrderWorkerNotFound = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{Guid.NewGuid()}/workers",
            new
            {
                firstName = "Missing",
                lastName = "Order",
                phone = "+48 701 300 302",
                email = $"missing_order_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.NotFound, createOrderWorkerNotFound.StatusCode);
        var createOrderWorkerNotFoundPayload = await createOrderWorkerNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(createOrderWorkerNotFoundPayload);
        Assert.Equal("ORDER_NOT_FOUND", createOrderWorkerNotFoundPayload.Code);

        var coordinatorGetDenied = await coordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/workers");
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorGetDenied.StatusCode);
        var coordinatorGetDeniedPayload = await coordinatorGetDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorGetDeniedPayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorGetDeniedPayload.Code);

        var coordinatorPostDenied = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/workers",
            new
            {
                firstName = "Denied",
                lastName = "Coordinator",
                phone = "+48 701 300 303",
                email = $"coordinator_denied_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorPostDenied.StatusCode);
        var coordinatorPostDeniedPayload = await coordinatorPostDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorPostDeniedPayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorPostDeniedPayload.Code);
    }


    [Fact]
    public async Task Planning_calendar_future_and_subcontractors_endpoints_cover_happy_validation_and_permission()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var subcontractorsResponse = await coordinatorClient.GetAsync("/api/orders-v2/subcontractors");
        Assert.Equal(HttpStatusCode.OK, subcontractorsResponse.StatusCode);
        var subcontractors = await subcontractorsResponse.Content.ReadFromJsonAsync<List<OrderV2SubcontractorResponse>>();
        Assert.NotNull(subcontractors);
        Assert.Contains(subcontractors, x => x.SubcontractorId == seeded.SubcontractorId);

        var subcontractorsDenied = await specialistClient.GetAsync("/api/orders-v2/subcontractors");
        Assert.Equal(HttpStatusCode.Forbidden, subcontractorsDenied.StatusCode);
        var subcontractorsDeniedPayload = await subcontractorsDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(subcontractorsDeniedPayload);
        Assert.Equal("PERMISSION_DENIED", subcontractorsDeniedPayload.Code);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Future 1",
            sapNumber = "SAP-FUTURE-1",
            executionDate = "2026-03-20",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);

        var future = await coordinatorClient.GetAsync("/api/orders-v2/planning/calendar/future?from=2026-03-01&limit=1");
        Assert.Equal(HttpStatusCode.OK, future.StatusCode);
        var futureRows = await future.Content.ReadFromJsonAsync<List<OrderV2PlanningCalendarItemResponse>>();
        Assert.NotNull(futureRows);
        Assert.True(futureRows.Count <= 1);

        var futureValidation = await coordinatorClient.GetAsync("/api/orders-v2/planning/calendar/future?from=bad-date");
        Assert.Equal(HttpStatusCode.BadRequest, futureValidation.StatusCode);
        var futureValidationPayload = await futureValidation.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(futureValidationPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", futureValidationPayload.Code);
    }


    [Fact]
    public async Task Revoke_subcontractor_assignment_returns_not_found_when_assignment_does_not_exist()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Revoke 1",
            sapNumber = "SAP-REVOKE-1",
            executionDate = "2026-03-22",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var revoke = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment/revoke", content: null);
        Assert.Equal(HttpStatusCode.NotFound, revoke.StatusCode);
        var revokePayload = await revoke.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(revokePayload);
        Assert.Equal("ORDER_ASSIGNMENT_NOT_FOUND", revokePayload.Code);
    }


}


