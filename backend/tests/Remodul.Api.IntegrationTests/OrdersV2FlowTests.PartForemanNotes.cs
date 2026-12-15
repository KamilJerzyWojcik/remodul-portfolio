using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Foreman_additional_note_is_idempotent_and_visible_in_workflow()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        using var specialistClient = CreateAuthedClient(await Login(seeded.SpecialistLogin, "HASLO2"));
        using var coordinatorClient = CreateAuthedClient(await Login(seeded.CoordinatorLogin, "HASLO4"));
        using var workerClient = CreateAuthedClient(await Login(seeded.WorkerLogin, "HASLO6"));
        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);
        var order = await CreateOwnCrewExecutionOrderForPwaForeman(
            seeded,
            specialistClient,
            coordinatorClient,
            foremanWorkerId,
            "Warszawa, ul. Notatek 1",
            "SAP-FOREMAN-NOTES-01");

        var request = new
        {
            body = "  Uwaga na sufit\nDrugi wiersz  ",
            mutationId = "foreman-note-1",
        };

        var firstCreate = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            request);
        Assert.Equal(HttpStatusCode.OK, firstCreate.StatusCode);

        var duplicateCreate = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            request);
        Assert.Equal(HttpStatusCode.OK, duplicateCreate.StatusCode);

        var workflow = await coordinatorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);

        var note = Assert.Single(workflow.AdditionalNotes ?? []);
        Assert.False(string.IsNullOrWhiteSpace(note.NoteId));
        Assert.Equal("Uwaga na sufit\nDrugi wiersz", note.Body);
        Assert.False(string.IsNullOrWhiteSpace(note.CreatedAt));
        Assert.Equal("Pracownik", note.AddedByRole);
        Assert.Equal("foreman-note-1", note.MutationId);
    }

    [Fact]
    public async Task Foreman_additional_note_rejects_empty_long_and_missing_mutation_id()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        using var specialistClient = CreateAuthedClient(await Login(seeded.SpecialistLogin, "HASLO2"));
        using var coordinatorClient = CreateAuthedClient(await Login(seeded.CoordinatorLogin, "HASLO4"));
        using var workerClient = CreateAuthedClient(await Login(seeded.WorkerLogin, "HASLO6"));
        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);
        var order = await CreateOwnCrewExecutionOrderForPwaForeman(
            seeded,
            specialistClient,
            coordinatorClient,
            foremanWorkerId,
            "Warszawa, ul. Notatek 2",
            "SAP-FOREMAN-NOTES-02");

        var emptyResponse = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            new { body = "   ", mutationId = "foreman-note-empty" });
        await AssertValidationField(emptyResponse, "body");

        var tooLongResponse = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            new { body = new string('x', 301), mutationId = "foreman-note-long" });
        await AssertValidationField(tooLongResponse, "body");

        var missingMutationResponse = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            new { body = "Notatka", mutationId = "   " });
        await AssertValidationField(missingMutationResponse, "mutationId");
    }

    [Fact]
    public async Task Foreman_additional_note_requires_mobile_foreman_record_scope()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        using var specialistClient = CreateAuthedClient(await Login(seeded.SpecialistLogin, "HASLO2"));
        using var coordinatorClient = CreateAuthedClient(await Login(seeded.CoordinatorLogin, "HASLO4"));
        using var outsiderCoordinatorClient = CreateAuthedClient(await Login(seeded.OutsiderCoordinatorLogin, "HASLO8"));
        using var workerClient = CreateAuthedClient(await Login(seeded.WorkerLogin, "HASLO6"));
        var secondWorker = await SeedWorkerActor(
            seeded.ContractorOwnerLogin,
            "note_scope_worker",
            "Ola",
            "Monter",
            "+48 700 444 555",
            "HASLO9");
        using var nonForemanWorkerClient = CreateAuthedClient(await Login(secondWorker.Login, secondWorker.Password));
        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);
        var order = await CreateOwnCrewExecutionOrderForPwaForeman(
            seeded,
            specialistClient,
            coordinatorClient,
            foremanWorkerId,
            "Warszawa, ul. Notatek 3",
            "SAP-FOREMAN-NOTES-03");

        var coordinatorResponse = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            new { body = "Notatka", mutationId = "foreman-note-coordinator" });
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorResponse.StatusCode);

        var outsiderResponse = await outsiderCoordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            new { body = "Notatka", mutationId = "foreman-note-outsider" });
        Assert.Equal(HttpStatusCode.Forbidden, outsiderResponse.StatusCode);

        var nonForemanResponse = await nonForemanWorkerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            new { body = "Notatka", mutationId = "foreman-note-non-foreman" });
        Assert.Equal(HttpStatusCode.NotFound, nonForemanResponse.StatusCode);

        var workerResponse = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            new { body = "Notatka widoczna", mutationId = "foreman-note-worker" });
        Assert.Equal(HttpStatusCode.OK, workerResponse.StatusCode);
    }

    [Fact]
    public async Task Foreman_additional_note_requires_order_in_execution()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        using var specialistClient = CreateAuthedClient(await Login(seeded.SpecialistLogin, "HASLO2"));
        using var coordinatorClient = CreateAuthedClient(await Login(seeded.CoordinatorLogin, "HASLO4"));
        using var workerClient = CreateAuthedClient(await Login(seeded.WorkerLogin, "HASLO6"));
        var foremanWorkerId = await ReadWorkerIdByEmail(seeded.WorkerLogin);
        var order = await CreateOwnCrewExecutionOrderForPwaForeman(
            seeded,
            specialistClient,
            coordinatorClient,
            foremanWorkerId,
            "Warszawa, ul. Notatek 4",
            "SAP-FOREMAN-NOTES-04");
        await ForceOrderRuntimeState(
            order.OrderId,
            businessStatus: "Gotowe72h",
            formStage: "ZbieranieInformacji",
            exceptionMode: false);

        var response = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{order.OrderId}/foreman-workflow/notes",
            new { body = "Za wczesnie", mutationId = "foreman-note-before-execution" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    private static async Task AssertValidationField(HttpResponseMessage response, string field)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Contains(payload.FieldErrors ?? [], item => item.Field == field);
    }
}
