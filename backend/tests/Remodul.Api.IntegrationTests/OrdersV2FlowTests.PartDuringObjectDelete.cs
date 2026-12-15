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
    public async Task Foreman_can_delete_own_client_warehouse_object_and_it_disappears_from_workflow_response()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);

        var visibleObjectId = Guid.NewGuid().ToString();
        var createObject = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = visibleObjectId,
                name = "Agregat foreman",
                isClientWarehouse = true,
                mutationId = $"mut-create-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, createObject.StatusCode);

        var workflowBefore = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflowBefore);
        Assert.Contains(workflowBefore!.DuringObjects!, item => item.ObjectId == visibleObjectId);
        var beforeObject = workflowBefore.DuringObjects!.Single(item => item.ObjectId == visibleObjectId);
        Assert.Equal("foreman", beforeObject.CreatedByRole);

        var deleteResponse = await context.SubcontractorClient.SendAsync(new HttpRequestMessage(
            HttpMethod.Delete,
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{visibleObjectId}")
        {
            Content = JsonContent.Create(new { mutationId = $"mut-delete-{Guid.NewGuid():N}" }),
        });
        Assert.Equal(HttpStatusCode.OK, deleteResponse.StatusCode);

        var workflowAfter = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfter);
        Assert.DoesNotContain(workflowAfter!.DuringObjects!, item => item.ObjectId == visibleObjectId);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var entityExists = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .AnyAsync(x => x.OrderId == context.OrderId && x.Id.ToString() == visibleObjectId);
        Assert.False(entityExists);
    }

    [Fact]
    public async Task Foreman_cannot_delete_specialist_created_warehouse_delivery_object()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);

        Guid specialistWarehouseObjectId;
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == context.OrderId);
            specialistWarehouseObjectId = Guid.NewGuid();
            db.Set<OrderV2WarehouseDeliveryObjectEntity>().Add(new OrderV2WarehouseDeliveryObjectEntity
            {
                Id = specialistWarehouseObjectId,
                OrderId = context.OrderId,
                ContractorAccountId = order.ContractorAccountId,
                Name = "Lodowka specjalisty",
                Tag = "Magazyn klienta",
                Status = "Do wysyłki (magazyn klienta)",
                Sequence = 99,
                CreatedAt = DateTimeOffset.UtcNow,
                CreatedByRole = "specialist",
            });
            await db.SaveChangesAsync();
        }

        var deleteResponse = await context.SubcontractorClient.SendAsync(new HttpRequestMessage(
            HttpMethod.Delete,
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{specialistWarehouseObjectId}")
        {
            Content = JsonContent.Create(new { mutationId = $"mut-delete-{Guid.NewGuid():N}" }),
        });
        Assert.Equal(HttpStatusCode.Conflict, deleteResponse.StatusCode);

        await using var verifyScope = _fixture.Factory.Services.CreateAsyncScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var entityStillThere = await verifyDb.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .AnyAsync(x => x.Id == specialistWarehouseObjectId);
        Assert.True(entityStillThere);
    }

    [Fact]
    public async Task Foreman_upsert_does_not_take_over_specialist_warehouse_object_ownership()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);

        Guid specialistWarehouseObjectId;
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == context.OrderId);
            specialistWarehouseObjectId = Guid.NewGuid();
            db.Set<OrderV2WarehouseDeliveryObjectEntity>().Add(new OrderV2WarehouseDeliveryObjectEntity
            {
                Id = specialistWarehouseObjectId,
                OrderId = context.OrderId,
                ContractorAccountId = order.ContractorAccountId,
                Name = "Lodowka specjalisty",
                Tag = "Magazyn klienta",
                Status = "Do wysyłki (magazyn klienta)",
                Sequence = 99,
                CreatedAt = DateTimeOffset.UtcNow,
                CreatedByRole = "specialist",
            });
            await db.SaveChangesAsync();
        }

        var visibleObjectId = specialistWarehouseObjectId.ToString();

        // Foreman flushes the object-identity save (e.g. toggling "Magazyn klienta")
        // on an object that was originally declared by the specialist/coordinator.
        var foremanUpsert = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = visibleObjectId,
                name = "Lodowka specjalisty",
                isClientWarehouse = true,
                mutationId = $"mut-upsert-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, foremanUpsert.StatusCode);

        var workflowAfterUpsert = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfterUpsert);
        var upsertedObject = workflowAfterUpsert!.DuringObjects!.Single(item => item.ObjectId == visibleObjectId);
        Assert.Equal("specialist", upsertedObject.CreatedByRole);

        var deleteResponse = await context.SubcontractorClient.SendAsync(new HttpRequestMessage(
            HttpMethod.Delete,
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{visibleObjectId}")
        {
            Content = JsonContent.Create(new { mutationId = $"mut-delete-{Guid.NewGuid():N}" }),
        });
        Assert.Equal(HttpStatusCode.Conflict, deleteResponse.StatusCode);

        await using var verifyScope = _fixture.Factory.Services.CreateAsyncScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var entityStillThere = await verifyDb.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .AnyAsync(x => x.Id == specialistWarehouseObjectId);
        Assert.True(entityStillThere);
    }

    [Fact]
    public async Task Foreman_toggling_specialist_warehouse_object_off_and_on_does_not_take_over_ownership()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);

        Guid specialistWarehouseObjectId;
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == context.OrderId);
            specialistWarehouseObjectId = Guid.NewGuid();
            db.Set<OrderV2WarehouseDeliveryObjectEntity>().Add(new OrderV2WarehouseDeliveryObjectEntity
            {
                Id = specialistWarehouseObjectId,
                OrderId = context.OrderId,
                ContractorAccountId = order.ContractorAccountId,
                Name = "Lodowka specjalisty",
                Tag = "Magazyn klienta",
                Status = "Do wysyłki (magazyn klienta)",
                Sequence = 99,
                CreatedAt = DateTimeOffset.UtcNow,
                CreatedByRole = "specialist",
            });
            await db.SaveChangesAsync();
        }

        var visibleObjectId = specialistWarehouseObjectId.ToString();

        var toggleOff = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = visibleObjectId,
                name = "Lodowka specjalisty",
                isClientWarehouse = false,
                mutationId = $"mut-off-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, toggleOff.StatusCode);

        var toggleOn = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = visibleObjectId,
                name = "Lodowka specjalisty",
                isClientWarehouse = true,
                mutationId = $"mut-on-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, toggleOn.StatusCode);

        var workflowAfter = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfter);
        var toggledObject = workflowAfter!.DuringObjects!.Single(item => item.ObjectId == visibleObjectId);
        Assert.Equal("specialist", toggledObject.CreatedByRole);

        var deleteResponse = await context.SubcontractorClient.SendAsync(new HttpRequestMessage(
            HttpMethod.Delete,
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{visibleObjectId}")
        {
            Content = JsonContent.Create(new { mutationId = $"mut-delete-{Guid.NewGuid():N}" }),
        });
        Assert.Equal(HttpStatusCode.Conflict, deleteResponse.StatusCode);
    }

    [Fact]
    public async Task Foreman_can_delete_own_object_even_after_shots_were_captured()
    {
        using var context = await PrepareClientWarehouseDuringContext();
        await UnlockDuringForCroContext(context);

        var visibleObjectId = Guid.NewGuid().ToString();
        var createObject = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = visibleObjectId,
                name = "Agregat z 1 zdjeciem",
                isClientWarehouse = true,
                mutationId = $"mut-create-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, createObject.StatusCode);

        var front = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            context: "during",
            clientMediaId: $"front-{Guid.NewGuid():N}",
            visibleObjectId,
            shotKey: "front");

        var linkFront = await context.SubcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{visibleObjectId}/shots/front",
            new
            {
                clientPhotoId = front.ClientMediaId,
                mediaId = front.MediaId,
                mutationId = $"mut-link-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, linkFront.StatusCode);

        var deleteResponse = await context.SubcontractorClient.SendAsync(new HttpRequestMessage(
            HttpMethod.Delete,
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{visibleObjectId}")
        {
            Content = JsonContent.Create(new { mutationId = $"mut-delete-{Guid.NewGuid():N}" }),
        });
        Assert.Equal(HttpStatusCode.OK, deleteResponse.StatusCode);

        var workflowAfter = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfter);
        Assert.DoesNotContain(workflowAfter!.DuringObjects!, item => item.ObjectId == visibleObjectId);
    }
}
