using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Foreman_workflow_issue_endpoints_return_field_errors_for_oversized_strings()
    {
        using var context = await PrepareForemanMediaExecutionContext();

        var towarResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/issues/towar",
            new
            {
                photosCount = 1,
                note = new string('n', 301),
                mutationId = new string('m', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, towarResponse.StatusCode);
        var towarPayload = await towarResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(towarPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", towarPayload.Code);
        Assert.Contains(towarPayload.FieldErrors ?? [], error => error.Field == "note" && error.Message == "Maximum length is 300.");
        Assert.Contains(towarPayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");

        var scopeResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/issues/scope",
            new
            {
                scopeType = "expand",
                photosCount = 1,
                note = new string('n', 301),
                mutationId = new string('m', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, scopeResponse.StatusCode);
        var scopePayload = await scopeResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(scopePayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", scopePayload.Code);
        Assert.Contains(scopePayload.FieldErrors ?? [], error => error.Field == "note" && error.Message == "Maximum length is 300.");
        Assert.Contains(scopePayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");

        var decisionResponse = await context.CoordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/issues/scope/{new string('r', 101)}/decision",
            new
            {
                decision = "Approved",
                note = new string('n', 301),
                mutationId = new string('m', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, decisionResponse.StatusCode);
        var decisionPayload = await decisionResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(decisionPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", decisionPayload.Code);
        Assert.Contains(decisionPayload.FieldErrors ?? [], error => error.Field == "requestId" && error.Message == "Maximum length is 100.");
        Assert.Contains(decisionPayload.FieldErrors ?? [], error => error.Field == "note" && error.Message == "Maximum length is 300.");
        Assert.Contains(decisionPayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");
    }

    [Fact]
    public async Task Foreman_workflow_during_object_and_shot_endpoints_return_field_errors_for_oversized_strings()
    {
        using var context = await PrepareForemanMediaExecutionContext();

        var objectResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = new string('o', 101),
                name = new string('n', 301),
                mutationId = new string('m', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, objectResponse.StatusCode);
        var objectPayload = await objectResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(objectPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", objectPayload.Code);
        Assert.Contains(objectPayload.FieldErrors ?? [], error => error.Field == "objectId" && error.Message == "Maximum length is 100.");
        Assert.Contains(objectPayload.FieldErrors ?? [], error => error.Field == "name" && error.Message == "Maximum length is 300.");
        Assert.Contains(objectPayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");

        var shotResponse = await context.SubcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{new string('o', 101)}/shots/{new string('s', 33)}",
            new
            {
                clientPhotoId = new string('c', 101),
                mediaId = new string('d', 101),
                mutationId = new string('m', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, shotResponse.StatusCode);
        var shotPayload = await shotResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(shotPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", shotPayload.Code);
        Assert.Contains(shotPayload.FieldErrors ?? [], error => error.Field == "objectId" && error.Message == "Maximum length is 100.");
        Assert.Contains(shotPayload.FieldErrors ?? [], error => error.Field == "shotKey" && error.Message == "Maximum length is 32.");
        Assert.Contains(shotPayload.FieldErrors ?? [], error => error.Field == "clientPhotoId" && error.Message == "Maximum length is 100.");
        Assert.Contains(shotPayload.FieldErrors ?? [], error => error.Field == "mediaId" && error.Message == "Maximum length is 100.");
        Assert.Contains(shotPayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");
    }

    [Fact]
    public async Task Foreman_workflow_submit_endpoints_return_field_errors_for_oversized_strings()
    {
        using var context = await PrepareForemanMediaExecutionContext();

        var beforeResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/before/submit",
            new
            {
                activeClientMediaIds = new[]
                {
                    new string('a', 101),
                },
                mutationId = new string('m', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, beforeResponse.StatusCode);
        var beforePayload = await beforeResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(beforePayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", beforePayload.Code);
        Assert.Contains(beforePayload.FieldErrors ?? [], error => error.Field == "activeClientMediaIds[0]" && error.Message == "Maximum length is 100.");
        Assert.Contains(beforePayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");

        var afterResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/after/submit",
            new
            {
                activeClientMediaIds = new[]
                {
                    new string('a', 101),
                },
                mutationId = new string('m', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, afterResponse.StatusCode);
        var afterPayload = await afterResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(afterPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", afterPayload.Code);
        Assert.Contains(afterPayload.FieldErrors ?? [], error => error.Field == "activeClientMediaIds[0]" && error.Message == "Maximum length is 100.");
        Assert.Contains(afterPayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");
    }

    [Fact]
    public async Task Foreman_workflow_during_complete_returns_field_errors_for_oversized_strings()
    {
        using var context = await PrepareForemanMediaExecutionContext();

        var response = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/complete",
            new
            {
                objects = new[]
                {
                    new
                    {
                        objectId = new string('o', 101),
                        front = new { clientPhotoId = new string('c', 101), mediaId = new string('m', 101) },
                        left = new { clientPhotoId = new string('c', 101), mediaId = new string('m', 101) },
                        right = new { clientPhotoId = new string('c', 101), mediaId = new string('m', 101) },
                        back = new { clientPhotoId = new string('c', 101), mediaId = new string('m', 101) },
                        extraPhotos = new[]
                        {
                            new { clientPhotoId = new string('c', 101), mediaId = new string('m', 101) },
                        },
                    },
                },
                mutationId = new string('u', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "objects[0].objectId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "objects[0].front.clientPhotoId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "objects[0].front.mediaId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "objects[0].extraPhotos[0].clientPhotoId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "objects[0].extraPhotos[0].mediaId" && error.Message == "Maximum length is 100.");
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");
    }

    [Fact]
    public async Task Foreman_workflow_partner_decision_endpoints_return_field_errors_for_oversized_strings()
    {
        using var context = await PrepareForemanMediaExecutionContext();

        var beforeDecisionResponse = await context.CoordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "Approved",
                note = new string('n', 301),
                mutationId = new string('m', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, beforeDecisionResponse.StatusCode);
        var beforeDecisionPayload = await beforeDecisionResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(beforeDecisionPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", beforeDecisionPayload.Code);
        Assert.Contains(beforeDecisionPayload.FieldErrors ?? [], error => error.Field == "note" && error.Message == "Maximum length is 300.");
        Assert.Contains(beforeDecisionPayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");

        var afterDecisionResponse = await context.CoordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/after/decision",
            new
            {
                decision = "Approved",
                note = new string('n', 301),
                mutationId = new string('m', 101),
            });

        Assert.Equal(HttpStatusCode.BadRequest, afterDecisionResponse.StatusCode);
        var afterDecisionPayload = await afterDecisionResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(afterDecisionPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", afterDecisionPayload.Code);
        Assert.Contains(afterDecisionPayload.FieldErrors ?? [], error => error.Field == "note" && error.Message == "Maximum length is 300.");
        Assert.Contains(afterDecisionPayload.FieldErrors ?? [], error => error.Field == "mutationId" && error.Message == "Maximum length is 100.");
    }

    [Fact]
    public async Task Foreman_before_rejection_requires_non_empty_note()
    {
        using var context = await PrepareForemanMediaExecutionContext();

        var rejectResponse = await context.CoordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "   ",
                mutationId = $"reject-before-{Guid.NewGuid():N}",
            });

        Assert.Equal(HttpStatusCode.BadRequest, rejectResponse.StatusCode);
        var payload = await rejectResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "note" && error.Message == "Required when decision is rejected.");
    }

    [Fact]
    public async Task Foreman_after_rejection_requires_non_empty_note()
    {
        using var context = await PrepareForemanMediaExecutionContext();
        var seedPendingWorkDocumentation = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{context.OrderId}/seed-pending-foreman-before-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingWorkDocumentation.StatusCode);

        var rejectResponse = await context.CoordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/after/decision",
            new
            {
                decision = "rejected",
                note = "   ",
                mutationId = $"reject-after-{Guid.NewGuid():N}",
            });

        Assert.Equal(HttpStatusCode.BadRequest, rejectResponse.StatusCode);
        var payload = await rejectResponse.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
        Assert.Contains(payload.FieldErrors ?? [], error => error.Field == "note" && error.Message == "Required when decision is rejected.");
    }
}
