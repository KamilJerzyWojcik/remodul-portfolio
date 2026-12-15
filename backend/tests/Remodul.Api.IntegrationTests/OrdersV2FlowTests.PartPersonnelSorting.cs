using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Personnel_catalogs_list_newest_created_records_first()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var clientOwner = await Login(seeded.ClientOwnerLogin, "HASLO1");
        var specialist = await Login(seeded.SpecialistLogin, "HASLO2");
        var contractorOwner = await Login(seeded.ContractorOwnerLogin, "HASLO3");
        var coordinator = await Login(seeded.CoordinatorLogin, "HASLO4");

        using var clientOwnerClient = CreateAuthedClient(clientOwner);
        using var specialistClient = CreateAuthedClient(specialist);
        using var contractorOwnerClient = CreateAuthedClient(contractorOwner);
        using var coordinatorClient = CreateAuthedClient(coordinator);

        var suffix = Guid.NewGuid().ToString("N");
        var older = new DateTimeOffset(2030, 1, 1, 10, 0, 0, TimeSpan.Zero);
        var newer = older.AddMinutes(1);

        var olderSpecialistEmail = $"sort_specialist_older_{suffix}@example.com";
        var newerSpecialistEmail = $"sort_specialist_newer_{suffix}@example.com";
        await CreateManagedUser(clientOwnerClient, "/api/orders-v2/specialists", "Older", "Aaa", olderSpecialistEmail);
        await CreateManagedUser(clientOwnerClient, "/api/orders-v2/specialists", "Newer", "Zzz", newerSpecialistEmail);

        var olderCoordinatorEmail = $"sort_coordinator_older_{suffix}@example.com";
        var newerCoordinatorEmail = $"sort_coordinator_newer_{suffix}@example.com";
        await CreateManagedUser(contractorOwnerClient, "/api/orders-v2/coordinators", "Older", "Aaa", olderCoordinatorEmail);
        await CreateManagedUser(contractorOwnerClient, "/api/orders-v2/coordinators", "Newer", "Zzz", newerCoordinatorEmail);

        var olderPartnerEmail = $"sort_partner_older_{suffix}@example.com";
        var newerPartnerEmail = $"sort_partner_newer_{suffix}@example.com";
        await CreatePersonWithPassword(specialistClient, "/api/orders-v2/partners", "Older", "Aaa", olderPartnerEmail);
        await CreatePersonWithPassword(specialistClient, "/api/orders-v2/partners", "Newer", "Zzz", newerPartnerEmail);

        var olderWarehousemanEmail = $"sort_warehouseman_older_{suffix}@example.com";
        var newerWarehousemanEmail = $"sort_warehouseman_newer_{suffix}@example.com";
        await CreatePersonWithPassword(specialistClient, "/api/orders-v2/warehousemen", "Older", "Aaa", olderWarehousemanEmail);
        await CreatePersonWithPassword(specialistClient, "/api/orders-v2/warehousemen", "Newer", "Zzz", newerWarehousemanEmail);

        var olderWorkerEmail = $"sort_worker_older_{suffix}@example.com";
        var newerWorkerEmail = $"sort_worker_newer_{suffix}@example.com";
        await CreatePerson(coordinatorClient, "/api/orders-v2/workers", "Older", "Aaa", olderWorkerEmail);
        await CreatePerson(coordinatorClient, "/api/orders-v2/workers", "Newer", "Zzz", newerWorkerEmail);

        var olderSubcontractorEmail = $"sort_subcontractor_older_{suffix}@example.com";
        var newerSubcontractorEmail = $"sort_subcontractor_newer_{suffix}@example.com";
        await CreatePersonWithPassword(coordinatorClient, "/api/orders-v2/subcontractors", "Older", "Aaa", olderSubcontractorEmail);
        var newerSubcontractor = await CreatePersonWithPassword(coordinatorClient, "/api/orders-v2/subcontractors", "Newer", "Zzz", newerSubcontractorEmail);

        using var subcontractorSession = await _fixture.Factory.LoginAsCookieSession(
            newerSubcontractorEmail,
            newerSubcontractor.GeneratedPassword,
            browserSurface: "web");

        var olderOwnWorkerEmail = $"sort_own_worker_older_{suffix}@example.com";
        var newerOwnWorkerEmail = $"sort_own_worker_newer_{suffix}@example.com";
        await CreatePerson(subcontractorSession.Client, "/api/orders-v2/subcontractor/workers", "Older", "Aaa", olderOwnWorkerEmail);
        await CreatePerson(subcontractorSession.Client, "/api/orders-v2/subcontractor/workers", "Newer", "Zzz", newerOwnWorkerEmail);

        await SetCreatedAt(older, newer, new SortFixtureEmails(
            olderSpecialistEmail,
            newerSpecialistEmail,
            olderCoordinatorEmail,
            newerCoordinatorEmail,
            olderPartnerEmail,
            newerPartnerEmail,
            olderWarehousemanEmail,
            newerWarehousemanEmail,
            olderWorkerEmail,
            newerWorkerEmail,
            olderSubcontractorEmail,
            newerSubcontractorEmail,
            olderOwnWorkerEmail,
            newerOwnWorkerEmail));

        await AssertFirstEmail(clientOwnerClient, "/api/orders-v2/specialists?includeInactive=true", newerSpecialistEmail);
        await AssertFirstEmail(contractorOwnerClient, "/api/orders-v2/coordinators?includeInactive=true", newerCoordinatorEmail);
        await AssertFirstEmail(specialistClient, "/api/orders-v2/partners?includeInactive=true", newerPartnerEmail);
        await AssertFirstEmail(specialistClient, "/api/orders-v2/warehousemen?includeInactive=true", newerWarehousemanEmail);
        await AssertFirstEmail(coordinatorClient, "/api/orders-v2/workers?includeInactive=true", newerWorkerEmail);
        await AssertFirstEmail(coordinatorClient, "/api/orders-v2/subcontractors?includeInactive=true", newerSubcontractorEmail);
        await AssertFirstEmail(subcontractorSession.Client, "/api/orders-v2/subcontractor/workers?includeInactive=true", newerOwnWorkerEmail);
    }

    private static async Task CreateManagedUser(HttpClient client, string url, string firstName, string lastName, string email)
    {
        using var response = await CreatePerson(client, url, firstName, lastName, email);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    private static async Task<PersonWithPassword> CreatePersonWithPassword(HttpClient client, string url, string firstName, string lastName, string email)
    {
        using var response = await CreatePerson(client, url, firstName, lastName, email);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<PersonWithPassword>();
        Assert.NotNull(payload);
        Assert.False(string.IsNullOrWhiteSpace(payload.GeneratedPassword));
        return payload;
    }

    private static async Task<HttpResponseMessage> CreatePerson(HttpClient client, string url, string firstName, string lastName, string email)
        => await client.PostAsJsonAsync(url, new
        {
            firstName,
            lastName,
            phone = "+48 700 900 100",
            email,
        });

    private async Task SetCreatedAt(DateTimeOffset older, DateTimeOffset newer, SortFixtureEmails emails)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        await SetActorProfileCreatedAt(db, emails.OlderSpecialistEmail, older);
        await SetActorProfileCreatedAt(db, emails.NewerSpecialistEmail, newer);
        await SetActorProfileCreatedAt(db, emails.OlderCoordinatorEmail, older);
        await SetActorProfileCreatedAt(db, emails.NewerCoordinatorEmail, newer);

        await SetPartnerCreatedAt(db, emails.OlderPartnerEmail, older);
        await SetPartnerCreatedAt(db, emails.NewerPartnerEmail, newer);
        await SetWarehousemanCreatedAt(db, emails.OlderWarehousemanEmail, older);
        await SetWarehousemanCreatedAt(db, emails.NewerWarehousemanEmail, newer);
        await SetWorkerCreatedAt(db, emails.OlderWorkerEmail, older);
        await SetWorkerCreatedAt(db, emails.NewerWorkerEmail, newer);
        await SetSubcontractorCreatedAt(db, emails.OlderSubcontractorEmail, older);
        await SetSubcontractorCreatedAt(db, emails.NewerSubcontractorEmail, newer);
        await SetWorkerCreatedAt(db, emails.OlderOwnWorkerEmail, older);
        await SetWorkerCreatedAt(db, emails.NewerOwnWorkerEmail, newer);

        await db.SaveChangesAsync();
    }

    private static async Task SetActorProfileCreatedAt(RemodulDbContext db, string email, DateTimeOffset createdAt)
    {
        var profile = await db.Set<OrderV2ActorProfileEntity>().SingleAsync(x => x.Email == email);
        profile.CreatedAt = createdAt;
    }

    private static async Task SetPartnerCreatedAt(RemodulDbContext db, string email, DateTimeOffset createdAt)
    {
        var contact = await db.Set<OrderV2PartnerContactEntity>().SingleAsync(x => x.Email == email);
        contact.CreatedAt = createdAt;
        var profile = await db.Set<OrderV2ActorProfileEntity>().SingleAsync(x => x.AccountId == contact.AccountId);
        profile.CreatedAt = createdAt;
    }

    private static async Task SetWarehousemanCreatedAt(RemodulDbContext db, string email, DateTimeOffset createdAt)
    {
        var contact = await db.Set<OrderV2WarehousemanContactEntity>().SingleAsync(x => x.Email == email);
        contact.CreatedAt = createdAt;
        var profile = await db.Set<OrderV2ActorProfileEntity>().SingleAsync(x => x.AccountId == contact.AccountId);
        profile.CreatedAt = createdAt;
    }

    private static async Task SetWorkerCreatedAt(RemodulDbContext db, string email, DateTimeOffset createdAt)
    {
        var worker = await db.Set<OrderV2WorkerEntity>().SingleAsync(x => x.Email == email);
        worker.CreatedAt = createdAt;
    }

    private static async Task SetSubcontractorCreatedAt(RemodulDbContext db, string email, DateTimeOffset createdAt)
    {
        var subcontractor = await db.Set<OrderV2SubcontractorEntity>().SingleAsync(x => x.Email == email);
        subcontractor.CreatedAt = createdAt;
        if (subcontractor.AccountId is Guid accountId)
        {
            var profile = await db.Set<OrderV2ActorProfileEntity>().SingleAsync(x => x.AccountId == accountId);
            profile.CreatedAt = createdAt;
        }
    }

    private static async Task AssertFirstEmail(HttpClient client, string url, string expectedEmail)
    {
        var response = await client.GetFromJsonAsync<JsonArray>(url);
        Assert.NotNull(response);
        Assert.NotEmpty(response);
        var first = Assert.IsType<JsonObject>(response[0]);
        Assert.Equal(expectedEmail, first["email"]?.GetValue<string>());
    }

    private sealed record PersonWithPassword(string GeneratedPassword);

    private sealed record SortFixtureEmails(
        string OlderSpecialistEmail,
        string NewerSpecialistEmail,
        string OlderCoordinatorEmail,
        string NewerCoordinatorEmail,
        string OlderPartnerEmail,
        string NewerPartnerEmail,
        string OlderWarehousemanEmail,
        string NewerWarehousemanEmail,
        string OlderWorkerEmail,
        string NewerWorkerEmail,
        string OlderSubcontractorEmail,
        string NewerSubcontractorEmail,
        string OlderOwnWorkerEmail,
        string NewerOwnWorkerEmail);
}
