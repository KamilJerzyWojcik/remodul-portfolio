using System.Net;
using System.Net.Http.Json;
using System.Threading.Channels;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;

namespace Remodul.Api.IntegrationTests;

// Faza 4 — auto-join acct:{accountId} w OnConnectedAsync (Z4). Reprodukuje 3 zgłoszone bugi:
// klient łączy się i NIE woła SubscribeActorInbox/SubscribeOrder. Dzisiaj (wyścig connect↔subscribe)
// event by minął; po auto-join połączenie należy do swojej grupy już w momencie connectu, więc
// event z fan-outu do audiencji (acct:{id}) dociera na żywo bez round-tripu klienta.
public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Partner_receives_start_execution_via_auto_join_without_explicit_subscribe()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var partnerSession = await _fixture.Factory.LoginAsCookieSession(seeded.PartnerLogin, "HASLO-PARTNER", "pwa");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var workerId = await ReadWorkerIdForLogin(seeded.WorkerLogin);
        var orderId = await CreateOrderAssignedToWorkerBeforeExecution(seeded, specialistClient, coordinatorClient, workerId);

        await using var connection = BuildOrdersRealtimePwaConnection(partnerSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message => messages.Writer.TryWrite(message));

        await connection.StartAsync();
        // No group subscription — only a readiness barrier guaranteeing the acct auto-join is in place.
        await connection.InvokeAsync("Ping");

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader, m => m.OrderId == orderId && m.ChangeKind == "workflow");
        Assert.True(workflowMessage.EventId > 0);
    }

    [Fact]
    public async Task Worker_receives_start_execution_via_auto_join_without_explicit_subscribe()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var workerSession = await _fixture.Factory.LoginAsCookieSession(seeded.WorkerLogin, "HASLO6", "pwa");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var workerId = await ReadWorkerIdForLogin(seeded.WorkerLogin);
        var orderId = await CreateOrderAssignedToWorkerBeforeExecution(seeded, specialistClient, coordinatorClient, workerId);

        await using var connection = BuildOrdersRealtimePwaConnection(workerSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message => messages.Writer.TryWrite(message));

        await connection.StartAsync();
        // No group subscription — only a readiness barrier guaranteeing the acct auto-join is in place.
        await connection.InvokeAsync("Ping");

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader, m => m.OrderId == orderId && m.ChangeKind == "workflow");
        Assert.True(workflowMessage.EventId > 0);
    }

    [Fact]
    public async Task Partner_receives_before_decision_via_auto_join_without_explicit_subscribe()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var partnerSession = await _fixture.Factory.LoginAsCookieSession(seeded.PartnerLogin, "HASLO-PARTNER", "pwa");

        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        await using var connection = BuildOrdersRealtimePwaConnection(partnerSession);
        var messages = Channel.CreateUnbounded<OrdersRealtimeMessage>();
        connection.On<OrdersRealtimeMessage>("OrderChanged", message => messages.Writer.TryWrite(message));

        await connection.StartAsync();
        // No group subscription — only a readiness barrier guaranteeing the acct auto-join is in place.
        await connection.InvokeAsync("Ping");

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new { decision = "approved", note = string.Empty });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var workflowMessage = await ReadRealtimeMessage(messages.Reader, m => m.OrderId == orderId && m.ChangeKind == "workflow");
        Assert.True(workflowMessage.EventId > 0);
    }

    // PWA-surface connection: carries the X-Remodul-Surface=pwa header so the hub auto-joins the
    // connection to its acct:{accountId} group in OnConnectedAsync (Z4).
    private HubConnection BuildOrdersRealtimePwaConnection(AuthenticatedTestSession session)
        => new HubConnectionBuilder()
            .WithUrl(new Uri(_fixture.Client.BaseAddress!, "/hubs/orders-v2"), options =>
            {
                options.Headers.Add("Cookie", session.CookieHeader);
                options.Headers.Add("X-Remodul-Surface", "pwa");
                options.Transports = HttpTransportType.LongPolling;
                options.HttpMessageHandlerFactory = _ => _fixture.Factory.Server.CreateHandler();
            })
            .Build();
}
