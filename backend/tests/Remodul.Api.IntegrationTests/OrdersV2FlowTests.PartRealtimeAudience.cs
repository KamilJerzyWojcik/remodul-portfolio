using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

// Faza 1 — matryca audiencji: każdy zapisany realtime event musi nieść denormalizowaną
// listę kont (Z3) obejmującą wszystkich uczestników zlecenia. To źródło prawdy dla fan-outu
// do grup acct:{accountId}. Brak konta w audiencji = cichy miss eventu u danej roli (bug #1/#2/#3).
public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Workflow_event_audience_contains_partner_and_coordinator_accounts()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var orderId = await CreateRealtimeReadyOrder(seeded, specialistClient, coordinatorClient);

        var partnerAccountId = await ReadAccountIdForLogin(seeded.PartnerLogin);
        var coordinatorAccountId = await ReadAccountIdForLogin(seeded.CoordinatorLogin);

        var audience = await ReadLatestRealtimeEventAudienceForOrder(orderId);

        Assert.Contains(partnerAccountId, audience);
        Assert.Contains(coordinatorAccountId, audience);
    }

    [Fact]
    public async Task Workflow_event_audience_contains_assigned_worker_account()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerId = await ReadWorkerIdForLogin(seeded.WorkerLogin);
        var orderId = await CreateRealtimeReadyOrderForWorker(seeded, specialistClient, coordinatorClient, workerId);

        var workerAccountId = await ReadAccountIdForLogin(seeded.WorkerLogin);

        var audience = await ReadLatestRealtimeEventAudienceForOrder(orderId);

        Assert.Contains(workerAccountId, audience);
    }

    private async Task<Guid> ReadAccountIdForLogin(string login)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        return await db.Set<Remodul.Iam.Infrastructure.AccountEntity>()
            .AsNoTracking()
            .Where(x => x.Login == login)
            .Select(x => x.Id)
            .SingleAsync();
    }

    private async Task<IReadOnlyList<Guid>> ReadLatestRealtimeEventAudienceForOrder(Guid orderId)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var json = await db.Set<OrderV2RealtimeEventEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId)
            .OrderByDescending(x => x.Id)
            .Select(x => x.AudienceAccountIdsJson)
            .FirstOrDefaultAsync();

        return string.IsNullOrWhiteSpace(json)
            ? []
            : System.Text.Json.JsonSerializer.Deserialize<List<Guid>>(json) ?? [];
    }
}
