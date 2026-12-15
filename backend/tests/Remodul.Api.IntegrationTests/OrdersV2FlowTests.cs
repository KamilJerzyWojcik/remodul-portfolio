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
using Remodul.Orders.Infrastructure.Persistence;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Collaboration.Domain;
using Remodul.Iam.Application.Ports;
using Remodul.Iam.Domain;

namespace Remodul.Api.IntegrationTests;


public sealed partial class OrdersV2FlowTests : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture;

    public OrdersV2FlowTests(PostgresDatabaseFixture fixture)
    {
        _fixture = fixture;
    }

    private async Task ResetTestState()
    {
        var reset = await _fixture.Client.PostAsync("/api/test/reset", content: null);
        reset.EnsureSuccessStatusCode();
        await SetClock("2026-02-01");
    }

    private async Task SetClock(string? today)
    {
        var clock = await _fixture.Client.PostAsJsonAsync("/api/test/clock", new { today });
        clock.EnsureSuccessStatusCode();
    }

    private async Task EnsureActiveContract(SeededOrdersV2Fixture seeded, int templateDayOfWeek, int leadTimeDays)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var partnership = await db.Set<PartnershipEntity>()
            .AsNoTracking()
            .SingleAsync(
                x => x.ClientAccountId == seeded.ClientTenantId
                     && x.ContractorAccountId == seeded.ContractorTenantId);

        var existingContract = await db.Set<ContractEntity>().SingleOrDefaultAsync(x => x.PartnershipId == partnership.Id);
        if (existingContract is not null)
        {
            existingContract.Status = ContractStatus.Active;
            existingContract.TemplateDayOfWeek = templateDayOfWeek;
            existingContract.LeadTimeDays = leadTimeDays;
        }
        else
        {
            db.Set<ContractEntity>().Add(new ContractEntity
            {
                Id = Guid.NewGuid(),
                PartnershipId = partnership.Id,
                Status = ContractStatus.Active,
                TemplateDayOfWeek = templateDayOfWeek,
                ArrivalFrom = new TimeOnly(7, 0),
                ArrivalTo = new TimeOnly(9, 0),
                LeadTimeDays = leadTimeDays,
                CancellationFreeDays = 3,
                DeviationsRequireJustification = true,
                PendingAcceptanceByRole = PartyRole.None,
                DraftOwnerRole = null,
                DraftTemplateDayOfWeek = null,
                DraftArrivalFrom = null,
                DraftArrivalTo = null,
                DraftLeadTimeDays = null,
            });
        }

        await db.SaveChangesAsync();
    }

    private async Task DisableActiveContract(SeededOrdersV2Fixture seeded)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var partnership = await db.Set<PartnershipEntity>()
            .AsNoTracking()
            .SingleAsync(
                x => x.ClientAccountId == seeded.ClientTenantId
                     && x.ContractorAccountId == seeded.ContractorTenantId);

        var existingContract = await db.Set<ContractEntity>().SingleOrDefaultAsync(x => x.PartnershipId == partnership.Id);
        if (existingContract is not null)
            existingContract.Status = ContractStatus.Closed;

        await db.SaveChangesAsync();
    }

    private async Task<SeededOrdersV2Fixture> SeedOrdersV2Fixture()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientOwnerLogin = $"client_owner_{suffix}";
        var specialistLogin = $"specialist_{suffix}";
        var contractorOwnerLogin = $"contractor_owner_{suffix}";
        var coordinatorLogin = $"coordinator_{suffix}";
        var subcontractorLogin = $"subcontractor_{suffix}";
        var outsiderClientOwnerLogin = $"client_owner_out_{suffix}";
        var outsiderSpecialistLogin = $"specialist_out_{suffix}";
        var outsiderSubcontractorLogin = $"subcontractor_out_{suffix}";
        var workerLogin = $"worker_{suffix}";
        var outsiderContractorOwnerLogin = $"contractor_owner_out_{suffix}";
        var outsiderCoordinatorLogin = $"coordinator_out_{suffix}";
        var partnerLogin = $"partner_{suffix}@example.com";
        var partnerAccountId = Guid.NewGuid();
        var subcontractorId = Guid.NewGuid();

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new
                {
                    companyName = "Klient Tenant",
                    login = clientOwnerLogin,
                    password = "HASLO1",
                    role = "Client",
                    status = "Active",
                },
                new
                {
                    companyName = "Klient Tenant",
                    login = specialistLogin,
                    password = "HASLO2",
                    role = "Client",
                    status = "Active",
                },
                new
                {
                    companyName = "Wykonawca Tenant",
                    login = contractorOwnerLogin,
                    password = "HASLO3",
                    role = "Contractor",
                    status = "Active",
                },
                new
                {
                    companyName = "Wykonawca Tenant",
                    login = coordinatorLogin,
                    password = "HASLO4",
                    role = "Contractor",
                    status = "Active",
                },
                new
                {
                    companyName = "Wykonawca Tenant",
                    login = subcontractorLogin,
                    password = "HASLO5",
                    role = "Contractor",
                    status = "Active",
                },
                new
                {
                    companyName = "Wykonawca Tenant",
                    login = workerLogin,
                    password = "HASLO6",
                    role = "Contractor",
                    status = "Active",
                },
                new
                {
                    companyName = "Klient Outside",
                    login = outsiderClientOwnerLogin,
                    password = "HASLO10",
                    role = "Client",
                    status = "Active",
                },
                new
                {
                    companyName = "Klient Outside",
                    login = outsiderSpecialistLogin,
                    password = "HASLO11",
                    role = "Client",
                    status = "Active",
                },
                new
                {
                    companyName = "Wykonawca Outside",
                    login = outsiderSubcontractorLogin,
                    password = "HASLO9",
                    role = "Contractor",
                    status = "Active",
                },
                new
                {
                    companyName = "Wykonawca Outside",
                    login = outsiderContractorOwnerLogin,
                    password = "HASLO7",
                    role = "Contractor",
                    status = "Active",
                },
                new
                {
                    companyName = "Wykonawca Outside",
                    login = outsiderCoordinatorLogin,
                    password = "HASLO8",
                    role = "Contractor",
                    status = "Active",
                },
            },
            ordersV2Profiles = new object[]
            {
                new { login = specialistLogin, ordersRole = "Specjalista", tenantLogin = clientOwnerLogin },
                new { login = coordinatorLogin, ordersRole = "Koordynator", tenantLogin = contractorOwnerLogin },
                new { login = subcontractorLogin, ordersRole = "Podwykonawca", tenantLogin = contractorOwnerLogin },
                new { login = workerLogin, ordersRole = "Pracownik", tenantLogin = contractorOwnerLogin },
                new { login = outsiderSpecialistLogin, ordersRole = "Specjalista", tenantLogin = outsiderClientOwnerLogin },
                new { login = outsiderCoordinatorLogin, ordersRole = "Koordynator", tenantLogin = outsiderContractorOwnerLogin },
                new { login = outsiderSubcontractorLogin, ordersRole = "Podwykonawca", tenantLogin = outsiderContractorOwnerLogin },
            },
            ordersV2Partners = new object[]
            {
                new
                {
                    id = partnerAccountId,
                    clientLogin = clientOwnerLogin,
                    firstName = "Anna",
                    lastName = "Partner",
                    phone = "+48 700 300 201",
                    email = partnerLogin,
                    password = "HASLO-PARTNER",
                    isActive = true,
                },
            },
        });
        seedResponse.EnsureSuccessStatusCode();

        var adminToken = await Login("admin", "admin");
        using var adminClient = CreateAuthedClient(adminToken);

        var accounts = await adminClient.GetFromJsonAsync<List<AccountListItemResponse>>("/api/admin/accounts");
        Assert.NotNull(accounts);

        var clientTenant = Assert.Single(accounts, x => x.Login == clientOwnerLogin);
        var contractorTenant = Assert.Single(accounts, x => x.Login == contractorOwnerLogin);
        var specialist = Assert.Single(accounts, x => x.Login == specialistLogin);
        var coordinator = Assert.Single(accounts, x => x.Login == coordinatorLogin);
        var subcontractorAccount = Assert.Single(accounts, x => x.Login == subcontractorLogin);
        var worker = Assert.Single(accounts, x => x.Login == workerLogin);
        var outsiderCoordinator = Assert.Single(accounts, x => x.Login == outsiderCoordinatorLogin);

        var partnership = await adminClient.PostAsJsonAsync("/api/admin/partnerships", new
        {
            clientAccountId = clientTenant.AccountId,
            contractorAccountId = contractorTenant.AccountId,
        });
        partnership.EnsureSuccessStatusCode();

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();

        var specialistProfile = await db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.AccountId == specialist.AccountId);
        Assert.NotNull(specialistProfile);
        Assert.Equal("Specjalista", specialistProfile.OrdersRole);
        Assert.Equal(clientTenant.AccountId, specialistProfile.TenantAccountId);

        db.Set<OrderV2SubcontractorEntity>().Add(new OrderV2SubcontractorEntity
        {
            Id = subcontractorId,
            ContractorAccountId = contractorTenant.AccountId,
            FirstName = "Piotr",
            LastName = "Podwykonawca",
            Phone = "+48 600 300 200",
            Email = $"podwykonawca_{suffix}@example.com",
            PasswordHash = "hash",
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
        });

        db.Set<OrderV2WorkerEntity>().Add(new OrderV2WorkerEntity
        {
            Id = Guid.NewGuid(),
            ContractorAccountId = contractorTenant.AccountId,
            SubcontractorId = null,
            FirstName = "Jan",
            LastName = "Brygadzista",
            Phone = "+48 700 123 456",
            Email = worker.Login,
            PasswordHash = null,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
        });

        await db.SaveChangesAsync();

        var fixture = new SeededOrdersV2Fixture(
            ClientTenantId: clientTenant.AccountId,
            ContractorTenantId: contractorTenant.AccountId,
            ClientOwnerLogin: clientTenant.Login,
            ContractorOwnerLogin: contractorTenant.Login,
            SpecialistLogin: specialist.Login,
            PartnerLogin: partnerLogin,
            CoordinatorLogin: coordinator.Login,
            SubcontractorLogin: subcontractorAccount.Login,
            OutsiderSpecialistLogin: outsiderSpecialistLogin,
            OutsiderSubcontractorLogin: outsiderSubcontractorLogin,
            WorkerLogin: worker.Login,
            OutsiderCoordinatorLogin: outsiderCoordinator.Login,
            PartnerId: partnerAccountId,
            SubcontractorId: subcontractorId);

        await EnsureActiveContract(fixture, templateDayOfWeek: 1, leadTimeDays: 7);
        return fixture;
    }

    private async Task<HttpClient> Login(string login, string password)
    {
        var session = await _fixture.Factory.LoginAsCookieSession(login, password);
        return session.Client;
    }

    private async Task<AuthenticatedTestSession> LoginSession(string login, string password)
        => await _fixture.Factory.LoginAsCookieSession(login, password);

    private static HttpClient CreateAuthedClient(HttpClient client) => client;

    private async Task CompleteDelegatedOrderReadyToStartExecution(
        SeededOrdersV2Fixture seeded,
        Guid orderId,
        HttpClient specialistClient,
        HttpClient coordinatorClient,
        HttpClient subcontractorClient,
        Guid coordinatorWorkerId,
        string estimatedAmount = "2450")
    {
        await CompleteSpecialistTechnicalDataForExecution(specialistClient, orderId);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount,
                foremanWorkerId = coordinatorWorkerId,
                workerIds = new[] { coordinatorWorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{orderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        await CompleteDelegatedSubcontractorCrew(orderId, seeded, subcontractorClient);
    }

    private static async Task CompleteSpecialistTechnicalDataForExecution(HttpClient specialistClient, Guid orderId)
    {
        var updateTechnical = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/stages/ZbieranieInformacji",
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
                warehouseTransportRequired = false,
                itemsToWarehouse = string.Empty,
                additionalInformation = "Na miejscu bedzie kierownik lokalu",
            });
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync(
            $"/api/orders-v2/orders/{orderId}/transitions/CompleteTechnicalDataBefore72h",
            content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);
    }

    private async Task<Guid> CompleteDelegatedSubcontractorCrew(
        Guid orderId,
        SeededOrdersV2Fixture seeded,
        HttpClient subcontractorClient)
    {
        var workerId = Guid.NewGuid();

        await using (var workerScope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var workerDb = workerScope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            workerDb.Set<OrderV2WorkerEntity>().Add(new OrderV2WorkerEntity
            {
                Id = workerId,
                SubcontractorId = seeded.SubcontractorId,
                ContractorAccountId = seeded.ContractorTenantId,
                FirstName = "Ala",
                LastName = "Monter",
                Phone = $"+48 700 {Random.Shared.Next(100, 999)} {Random.Shared.Next(100, 999)}",
                Email = $"delegated_worker_{Guid.NewGuid():N}@example.com",
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow,
            });
            await workerDb.SaveChangesAsync();
        }

        var completeCrew = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/subcontractor-assignment/complete",
            new
            {
                foremanWorkerId = workerId,
                workerIds = new[] { workerId },
            });
        Assert.Equal(HttpStatusCode.OK, completeCrew.StatusCode);

        return workerId;
    }

    private static async Task<HttpResponseMessage> UploadSignedModernizationProtocol(
        HttpClient client,
        Guid orderId,
        string fileName = "signed-modernization-protocol.pdf")
    {
        using var multipart = new MultipartFormDataContent();
        using var signedPdfContent = new ByteArrayContent("%PDF-1.4\n%%EOF"u8.ToArray());
        signedPdfContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        multipart.Add(signedPdfContent, "file", fileName);
        return await client.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/upload-signed", multipart);
    }

    private static async Task ApproveModernizationProtocolForExecution(
        HttpClient coordinatorClient,
        HttpClient partnerClient,
        Guid orderId,
        string fileName = "signed-modernization-protocol.pdf")
    {
        var generateProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/generate", content: null);
        Assert.Equal(HttpStatusCode.OK, generateProtocol.StatusCode);

        var uploadSignedProtocol = await UploadSignedModernizationProtocol(partnerClient, orderId, fileName);
        Assert.Equal(HttpStatusCode.OK, uploadSignedProtocol.StatusCode);

        var approveSignedProtocol = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/approve", content: null);
        Assert.Equal(HttpStatusCode.OK, approveSignedProtocol.StatusCode);
    }

    private static async Task<HttpResponseMessage> UploadSignedModernizationProtocolPhotos(
        HttpClient client,
        Guid orderId,
        params string[] fileNames)
    {
        using var multipart = new MultipartFormDataContent();
        var effectiveFileNames = fileNames.Length == 0
            ? ["signed-modernization-protocol-1.jpg", "signed-modernization-protocol-2.jpg"]
            : fileNames;
        var contents = new List<ByteArrayContent>();
        foreach (var fileName in effectiveFileNames)
        {
            var content = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
            content.Headers.ContentType = new MediaTypeHeaderValue(
                fileName.EndsWith(".png", StringComparison.OrdinalIgnoreCase)
                    ? "image/png"
                    : "image/jpeg");
            contents.Add(content);
            multipart.Add(content, "files", fileName);
        }

        return await client.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/upload-signed", multipart);
    }

    private static async Task<HttpResponseMessage> UploadSignedModernizationProtocolMixedTypes(
        HttpClient client,
        Guid orderId)
    {
        using var multipart = new MultipartFormDataContent();
        using var signedPdfContent = new ByteArrayContent("%PDF-1.4\n%%EOF"u8.ToArray());
        using var signedPhotoContent = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        signedPdfContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        signedPhotoContent.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        multipart.Add(signedPdfContent, "files", "signed-modernization-protocol.pdf");
        multipart.Add(signedPhotoContent, "files", "signed-modernization-protocol-1.jpg");
        return await client.PostAsync($"/api/orders-v2/orders/{orderId}/modernization-protocol/upload-signed", multipart);
    }

    private static async Task<HttpResponseMessage> ApproveWorkDocumentation(
        HttpClient coordinatorClient,
        Guid orderId)
        => await coordinatorClient.PostAsync($"/api/orders-v2/orders/{orderId}/work-documentation/coordinator-approval", content: null);

    private static async Task<HttpResponseMessage> UploadTechnicalPdf(
        HttpClient specialistClient,
        Guid orderId,
        string technology,
        string fileName = "technical.pdf")
    {
        using var multipart = new MultipartFormDataContent();
        using var fileContent = new ByteArrayContent("%PDF-1.4\n%%EOF"u8.ToArray());
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        multipart.Add(fileContent, "file", fileName);
        return await specialistClient.PostAsync($"/api/orders-v2/orders/{orderId}/technical-pdf/{technology}", multipart);
    }

    private static async Task<UploadedForemanMedia> UploadInitializedForemanMedia(
        HttpClient foremanClient,
        Guid orderId,
        string context,
        string clientMediaId,
        string? objectId = null,
        string? shotKey = null)
    {
        var initResponse = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-media/init",
            new
            {
                clientMediaId,
                context,
                objectId,
                shotKey,
                mime = "image/jpeg",
                size = 6,
                sha256 = (string?)null,
                mutationId = $"init-{clientMediaId}",
            });
        Assert.Equal(HttpStatusCode.OK, initResponse.StatusCode);

        var initPayload = await initResponse.Content.ReadFromJsonAsync<JsonObject>();
        var mediaId = initPayload?["mediaId"]?.GetValue<string>();
        Assert.False(string.IsNullOrWhiteSpace(mediaId));

        using (var binary = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]))
        {
            binary.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
            var uploadResponse = await foremanClient.PutAsync(
                $"/api/orders-v2/orders/{orderId}/foreman-media/{mediaId}/content",
                binary);
            Assert.Equal(HttpStatusCode.OK, uploadResponse.StatusCode);
        }

        return new UploadedForemanMedia(mediaId!, clientMediaId, context, objectId, shotKey);
    }

    private static async Task<UploadedForemanMedia> UploadCompletedForemanMedia(
        HttpClient foremanClient,
        Guid orderId,
        string context,
        string clientMediaId,
        string? objectId = null,
        string? shotKey = null,
        string? tagKind = null,
        string? tagValue = null,
        IReadOnlyList<ForemanPhotoTagPayload>? additionalTags = null)
    {
        var uploaded = await UploadInitializedForemanMedia(foremanClient, orderId, context, clientMediaId, objectId, shotKey);

        var completeResponse = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-media/{uploaded.MediaId}/complete",
            new
            {
                mutationId = $"complete-{clientMediaId}",
                tagKind,
                tagValue,
                additionalTags = (additionalTags ?? [])
                    .Select(tag => new { kind = tag.Kind, value = tag.Value })
                    .ToArray(),
            });
        Assert.Equal(HttpStatusCode.OK, completeResponse.StatusCode);

        return uploaded;
    }

    private static Task<HttpResponseMessage> CompleteForemanMediaReplacement(
        HttpClient foremanClient,
        Guid orderId,
        string mediaId,
        string replacementMediaId,
        string mutationId,
        string? tagKind = null,
        string? tagValue = null,
        IReadOnlyList<ForemanPhotoTagPayload>? additionalTags = null)
        => foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-media/{mediaId}/complete-replacement",
            new
            {
                mutationId,
                replacementMediaId,
                tagKind,
                tagValue,
                additionalTags = (additionalTags ?? [])
                    .Select(tag => new { kind = tag.Kind, value = tag.Value })
                    .ToArray(),
            });

    private static object CreateBeforeSubmitRequest(IEnumerable<UploadedForemanMedia> photos, string? mutationId = null)
        => new
        {
            activeClientMediaIds = photos.Select(photo => photo.ClientMediaId).ToArray(),
            mutationId,
        };

    private static object CreateAfterSubmitRequest(IEnumerable<UploadedForemanMedia> photos, string? mutationId = null)
        => new
        {
            activeClientMediaIds = photos.Select(photo => photo.ClientMediaId).ToArray(),
            mutationId,
        };

    private static async Task CompleteForemanBeforeStep(
        HttpClient foremanClient,
        HttpClient approverClient,
        Guid orderId,
        string mutationPrefix)
    {
        var suffix = Guid.NewGuid().ToString("N");
        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(
                foremanClient,
                orderId,
                clientMediaId: $"{mutationPrefix}-before-a-{suffix}",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet",
                additionalTags: []),
            await UploadCompletedForemanMedia(
                foremanClient,
                orderId,
                clientMediaId: $"{mutationPrefix}-before-b-{suffix}",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet",
                additionalTags: []),
            await UploadCompletedForemanMedia(
                foremanClient,
                orderId,
                clientMediaId: $"{mutationPrefix}-before-c-{suffix}",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet",
                additionalTags: []),
        };

        var submit = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: $"{mutationPrefix}-before-submit-{suffix}"));
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var decision = await approverClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Test setup: complete before step",
                mutationId = $"{mutationPrefix}-before-approve-{suffix}",
            });
        Assert.Equal(HttpStatusCode.OK, decision.StatusCode);
    }

    private static async Task CompleteForemanDuringStep(
        HttpClient foremanClient,
        Guid orderId,
        string objectId,
        string mutationPrefix)
    {
        var suffix = Guid.NewGuid().ToString("N");
        var createDuringObject = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name = "Pomieszczenie po demontazu",
                mutationId = $"{mutationPrefix}-during-object-{suffix}",
            });
        Assert.Equal(HttpStatusCode.OK, createDuringObject.StatusCode);

        var front = await UploadCompletedForemanMedia(foremanClient, orderId, "during", $"{mutationPrefix}-front-{suffix}", objectId, "front");
        var left = await UploadCompletedForemanMedia(foremanClient, orderId, "during", $"{mutationPrefix}-left-{suffix}", objectId, "left");
        var right = await UploadCompletedForemanMedia(foremanClient, orderId, "during", $"{mutationPrefix}-right-{suffix}", objectId, "right");
        var back = await UploadCompletedForemanMedia(foremanClient, orderId, "during", $"{mutationPrefix}-back-{suffix}", objectId, "back");

        foreach (var item in new[]
                 {
                     (ShotKey: "front", Photo: front),
                     (ShotKey: "left", Photo: left),
                     (ShotKey: "right", Photo: right),
                     (ShotKey: "back", Photo: back),
                 })
        {
            var shotSubmit = await foremanClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/objects/{objectId}/shots/{item.ShotKey}",
                new
                {
                    clientPhotoId = item.Photo.ClientMediaId,
                    mediaId = item.Photo.MediaId,
                    mutationId = $"{mutationPrefix}-during-shot-{item.ShotKey}-{suffix}",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
        }

        var completeDuring = await foremanClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{orderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        objectId,
                        new DuringPhotoRefPayload(front.ClientMediaId, front.MediaId),
                        new DuringPhotoRefPayload(left.ClientMediaId, left.MediaId),
                        new DuringPhotoRefPayload(right.ClientMediaId, right.MediaId),
                        new DuringPhotoRefPayload(back.ClientMediaId, back.MediaId)),
                ],
                mutationId: $"{mutationPrefix}-during-complete-{suffix}"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);
    }

    private static object CreateDuringCompleteRequest(IEnumerable<DuringObjectSnapshotPayload> objects, object? croGas = null, string? mutationId = null)
        => new
        {
            objects = objects
                .Select(
                    item => new
                    {
                        objectId = item.ObjectId,
                        front = new { item.Front.ClientPhotoId, item.Front.MediaId },
                        left = new { item.Left.ClientPhotoId, item.Left.MediaId },
                        right = new { item.Right.ClientPhotoId, item.Right.MediaId },
                        back = new { item.Back.ClientPhotoId, item.Back.MediaId },
                        extraPhotos = (item.ExtraPhotos ?? [])
                            .Select(extra => new { extra.ClientPhotoId, extra.MediaId })
                            .ToArray(),
                        isMissingOnStore = item.IsMissingOnStore,
                        completionMode = item.CompletionMode,
                        cancellationReason = item.CancellationReason,
                    })
                .ToArray(),
            croGas,
            mutationId,
        };

    private static void AddHistoryEntryWithPayloadMetadata(RemodulDbContext db, OrderV2HistoryEntryEntity entry)
    {
        if (entry.EventType.StartsWith("Foreman", StringComparison.Ordinal))
        {
            var metadata = ForemanHistoryMetadataReader.FromPayload(entry.PayloadJson);
            entry.MutationId ??= metadata.MutationId;
            entry.MediaId ??= metadata.MediaId;
            entry.RequestId ??= metadata.RequestId;
            entry.SyncRefId ??= metadata.SyncRefId;
            entry.ObjectId ??= metadata.ObjectId;
        }

        db.Set<OrderV2HistoryEntryEntity>().Add(entry);
    }

    private sealed record LoginResponse(string Role, Guid AccountId, string CompanyName, string? OrdersRole = null, Guid? TenantAccountId = null);
    private sealed record AccountListItemResponse(Guid AccountId, string Login);
    private sealed record UploadedForemanMedia(string MediaId, string ClientMediaId, string Context, string? ObjectId, string? ShotKey);
    private sealed record ForemanPhotoTagPayload(string Kind, string Value);
    private sealed record DuringPhotoRefPayload(string? ClientPhotoId, string? MediaId);
    private sealed record DuringObjectSnapshotPayload(
        string ObjectId,
        DuringPhotoRefPayload Front,
        DuringPhotoRefPayload Left,
        DuringPhotoRefPayload Right,
        DuringPhotoRefPayload Back,
        IReadOnlyList<DuringPhotoRefPayload>? ExtraPhotos = null,
        bool IsMissingOnStore = false,
        string CompletionMode = "photos",
        string? CancellationReason = null);

    private sealed record SeededOrdersV2Fixture(
        Guid ClientTenantId,
        Guid ContractorTenantId,
        string ClientOwnerLogin,
        string ContractorOwnerLogin,
        string SpecialistLogin,
        string PartnerLogin,
        string CoordinatorLogin,
        string SubcontractorLogin,
        string OutsiderSpecialistLogin,
        string OutsiderSubcontractorLogin,
        string WorkerLogin,
        string OutsiderCoordinatorLogin,
        Guid PartnerId,
        Guid SubcontractorId);

    private sealed record OrderV2StateResponse(
        Guid OrderId,
        string OrderNumber,
        string FormStage,
        string BusinessStatus,
        bool ExceptionMode,
        bool AwaitingExceptionDecision,
        string? ForemanWorkflowStatus = null,
        OrderV2StageDataResponse? StageData = null,
        OrderV2PartnerContactResponse? PartnerContact = null,
        string? ClientCompanyName = null,
        string? ContractorCompanyName = null,
        OrderV2SpecialistAccountResponse? CreatedBySpecialist = null,
        string? Location = null);

    private sealed record OrderV2StageDataResponse(
        OrderV2DataCollectionStageDataResponse DataCollection,
        OrderV2ExecutionStageDataResponse? Execution = null,
        OrderV2InvoiceStageDataResponse? Invoice = null);

    private sealed record OrderV2DataCollectionStageDataResponse(
        OrderV2TechnicalStageDataResponse SpecialistTechnical,
        List<OrderV2WarehouseDeliveryObjectResponse>? WarehouseDeliveryObjects,
        OrderV2CoordinatorDataCollectionStageDataResponse CoordinatorCrew,
        OrderV2CoordinatorStage2ProgressResponse? CoordinatorStage2 = null);

    private sealed record OrderV2WarehouseDeliveryObjectResponse(
        Guid ObjectId,
        string Name,
        string Tag,
        string Status,
        bool TransportToWarehouse,
        int Sequence);

    private sealed record OrderV2WarehouseRequestedObjectResponse(
        string Name,
        int Quantity);

    private sealed record OrderV2WarehouseDeliveryObjectCatalogItemResponse(
        string Name,
        int DefaultQuantity);

    private sealed record OrderV2TechnicalStageDataResponse(
        string KeysLocation,
        string OldTechnologyPdf,
        string NewTechnologyPdf,
        string WorkGuidelines,
        string CopperInstallationScope,
        string AggregatesLocation,
        string CrewWorkLimitations,
        string ItemsToTake,
        bool WarehouseTransportRequired,
        string ItemsToWarehouse,
        Guid? WarehousemanId,
        string WarehousemanName,
        List<OrderV2WarehouseRequestedObjectResponse>? WarehouseRequestedObjects,
        string AdditionalInformation,
        bool Complete);

    private sealed record OrderV2CoordinatorDataCollectionStageDataResponse(
        string Foreman,
        string Workers,
        Guid? ForemanWorkerId,
        List<Guid> WorkerIds,
        bool Complete);

    private sealed record OrderV2CoordinatorStage2ProgressResponse(
        string State,
        bool WarehouseObjectsRequired,
        bool WarehouseObjectsSatisfied,
        bool CoordinatorInputsSatisfied,
        bool SubcontractorCrewSatisfied,
        bool Complete);

    private sealed record OrderV2ExecutionStageDataResponse(
        string DemolitionAmount,
        string WorkDocumentationPdf,
        string WorkDocumentationFileName,
        string WorkDocumentationStoredPath,
        OrderV2GeneratedWorkDocumentationPdfResponse? GeneratedWorkDocumentationPdf = null,
        OrderV2WorkDocumentationApprovalResponse? WorkDocumentationApproval = null,
        OrderV2SealedWorkDocumentationPdfResponse? SealedWorkDocumentationPdf = null,
        string? ExecutionStartedAt = null,
        string? ExecutionDoneAt = null);

    private sealed record OrderV2InvoiceStageDataResponse(
        string InvoiceIssued,
        string WorkDocumentationPdf,
        string WorkDocumentationFileName,
        string WorkDocumentationStoredPath,
        OrderV2GeneratedWorkDocumentationPdfResponse? GeneratedWorkDocumentationPdf = null,
        OrderV2WorkDocumentationApprovalResponse? WorkDocumentationApproval = null,
        OrderV2SealedWorkDocumentationPdfResponse? SealedWorkDocumentationPdf = null);

    private sealed record OrderV2GeneratedWorkDocumentationPdfResponse(
        string FileName,
        string GeneratedAtUtc,
        Guid? GeneratedByUserId,
        string SourceFingerprint,
        bool IsDraft,
        bool IsStale,
        string Status);

    private sealed record OrderV2WorkDocumentationApprovalResponse(
        string State,
        string? ApprovedAtUtc,
        Guid? ApprovedByUserId,
        string? ApprovedSourceFingerprint,
        bool IsValid);

    private sealed record OrderV2SealedWorkDocumentationPdfResponse(
        string FileName,
        string SealedAtUtc,
        Guid? SealedByUserId,
        string SourceFingerprint,
        string Status);

    private sealed record OrderV2ListItemResponse(
        Guid OrderId,
        string OrderNumber,
        string Location,
        string FormStage,
        string BusinessStatus,
        OrderV2SpecialistAccountResponse? CreatedBySpecialist = null,
        string? ForemanWorkflowStatus = null,
        OrderV2PartnerContactResponse? PartnerContact = null,
        OrderV2OperationalContactResponse? ForemanContact = null,
        OrderV2OperationalContactResponse? WarehousemanContact = null,
        bool? WarehouseTransportRequired = null,
        bool? WorkDocumentationReadyForSealing = null,
        bool? SealedWorkDocumentationCreated = null);

    private sealed record OrderV2OperationalContactResponse(
        string? FullName,
        string? Phone);

    private sealed record OrderV2SpecialistAccountResponse(
        Guid AccountId,
        string DisplayName,
        string Login);

    private sealed record OrderV2ForemanWorkflowResponse(
        Guid OrderId,
        string ForemanWorkflowStatus,
        OrderV2ForemanWorkflowStepStatusesResponse StepStatuses,
        string NextAction,
        string? ForemanCompletionState = null,
        OrderV2PartnerContactResponse? PartnerContact = null,
        OrderV2ForemanBeforePartnerConfirmationResponse? BeforePartnerConfirmation = null,
        OrderV2ForemanAfterPartnerConfirmationResponse? AfterPartnerConfirmation = null,
        OrderV2ForemanBeforeApprovalResponse? BeforeApproval = null,
        OrderV2ForemanWorkflowProgressResponse? WorkflowProgress = null,
        OrderV2ForemanWorkflowMediaSummaryResponse? MediaSummary = null,
        OrderV2ForemanWorkflowDraftResponse? BeforeDraft = null,
        OrderV2ForemanWorkflowDraftResponse? AfterDraft = null,
        OrderV2ForemanAfterAttemptResponse? LatestAfterAttempt = null,
        List<OrderV2ForemanAfterAttemptResponse>? AfterAttempts = null,
        List<OrderV2ForemanWorkflowStepPhotoResponse>? BeforePhotos = null,
        List<OrderV2ForemanWorkflowStepPhotoResponse>? AfterPhotos = null,
        List<OrderV2ForemanWorkflowDuringObjectResponse>? DuringObjects = null,
        List<OrderV2ForemanAdditionalNoteResponse>? AdditionalNotes = null);

    private sealed record OrderV2ForemanAdditionalNoteResponse(
        string NoteId,
        string Body,
        string CreatedAt,
        string AddedByRole,
        string? MutationId);

    private sealed record OrderV2PartnerContactResponse(
        string? FullName,
        string? Phone,
        string? Email);

    private sealed record OrderV2ForemanWorkflowStatusResponse(
        Guid OrderId,
        string ForemanWorkflowStatus,
        string NextAction,
        string? ForemanCompletionState,
        OrderV2ForemanBeforePartnerConfirmationResponse? BeforePartnerConfirmation,
        OrderV2ForemanAfterPartnerConfirmationResponse? AfterPartnerConfirmation,
        OrderV2ForemanBeforeApprovalResponse? BeforeApproval,
        OrderV2ForemanWorkflowProgressResponse? WorkflowProgress,
        string? WaitingOwner,
        string? WaitingReason,
        int? WaitingSlaMinutes);

    private sealed record OrderV2ForemanBeforePartnerConfirmationResponse(
        string Status,
        string? SentAt,
        string? ConfirmedAt,
        string? DecisionNote = null);

    private sealed record OrderV2ForemanAfterPartnerConfirmationResponse(
        string Status,
        string? SentAt,
        string? ConfirmedAt,
        string? DecisionNote = null,
        string? ApprovedByRole = null);

    private sealed record OrderV2ForemanWorkflowDraftResponse(
        string Status,
        int? BaseAttemptNumber,
        int? AttemptNumber = null,
        List<OrderV2ForemanWorkflowStepPhotoResponse>? Photos = null);

    private sealed record OrderV2ForemanAfterAttemptResponse(
        int AttemptNumber,
        string Status,
        string SubmittedAt,
        string? DecidedAt,
        string? DecidedByRole,
        string? DecisionNote,
        List<OrderV2ForemanWorkflowStepPhotoResponse>? Photos = null);

    private sealed record OrderV2ForemanBeforeApprovalResponse(
        string State,
        string? SubmittedAt,
        string? ApprovedByRole,
        string? ApprovedAt);

    private sealed record OrdersV2MobileSyncBatchResponse(
        List<OrdersV2MobileSyncMutationResponse> Results);

    private sealed record OrdersV2MobileSyncMutationResponse(
        string MutationId,
        string Status,
        long? ServerVersion,
        string? ErrorCode,
        JsonObject? ServerStatePatch = null);

    private sealed record ForemanScopeIssueCreateResponse(
        string RequestId);

    private sealed record OrderV2ForemanWorkflowStepStatusesResponse(
        string Before,
        string During,
        string After);

    private sealed record OrderV2ForemanWorkflowProgressResponse(
        long Version,
        string CurrentStep,
        List<OrderV2ForemanWorkflowProgressStepResponse>? Steps = null,
        List<string>? AvailableActions = null);

    private sealed record OrderV2ForemanWorkflowProgressStepResponse(
        string StepId,
        string Status,
        bool CanOpen,
        List<string>? AvailableActions = null);

    private sealed record OrderV2ForemanWorkflowMediaSummaryResponse(
        int Total,
        int Before,
        int During,
        int After,
        int IssueTowar,
        int IssueScope,
        List<OrderV2ForemanWorkflowMediaItemResponse>? Latest = null);

    private sealed record OrderV2ForemanWorkflowMediaItemResponse(
        string MediaId,
        string Context,
        string? ObjectId,
        string? ShotKey,
        string? ClientMediaId,
        string? TagKind,
        string? TagValue,
        List<OrderV2PhotoTagResponse>? AdditionalTags,
        string? StoredPath,
        string? PreviewUrl,
        string? ContentType,
        long? Size,
        string CompletedAt);

    private sealed record OrderV2ForemanWorkflowStepPhotoResponse(
        string MediaId,
        string Context,
        string? ClientMediaId,
        string? TagKind,
        string? TagValue,
        List<OrderV2PhotoTagResponse>? AdditionalTags,
        string? StoredPath,
        string? PreviewUrl,
        string? ContentType,
        long? Size,
        string CompletedAt);

    private sealed record OrderV2ForemanWorkflowDuringObjectResponse(
        string ObjectId,
        string Name,
        string CreatedAt,
        OrderV2ForemanWorkflowDuringShotsResponse Shots,
        bool IsClientWarehouse = false,
        bool IsMissingOnStore = false,
        string CompletionMode = "photos",
        string? CancellationReason = null,
        string? CancelledAt = null,
        string? CancelledByRole = null,
        string? Tag = null,
        string? StatusLabel = null,
        OrderV2WarehouseReceiptSeriesResponse? WarehouseReceiptSeries = null,
        List<OrderV2WarehouseReceiptSlotResponse>? WarehouseReceiptSlots = null,
        List<OrderV2ForemanWorkflowDuringExtraPhotoResponse>? ExtraPhotos = null,
        string? CreatedByRole = null);

    private sealed record OrderV2ForemanWorkflowDuringShotsResponse(
        OrderV2ForemanWorkflowDuringShotResponse Front,
        OrderV2ForemanWorkflowDuringShotResponse Left,
        OrderV2ForemanWorkflowDuringShotResponse Right,
        OrderV2ForemanWorkflowDuringShotResponse Back);

    private sealed record OrderV2ForemanWorkflowDuringShotResponse(
        string Status,
        string? MediaId,
        string? ClientMediaId,
        string? PreviewUrl,
        string? StoredPath,
        string? CompletedAt);

    private sealed record OrderV2ForemanWorkflowDuringExtraPhotoResponse(
        string MediaId,
        string? ClientMediaId,
        string? PreviewUrl,
        string? StoredPath,
        string? CompletedAt);

    private sealed record OrderV2WarehouseReceiptSeriesResponse(
        string Status,
        int CompletedSlots,
        int TotalSlots);

    private sealed record OrderV2WarehouseReceiptSlotResponse(
        string SlotKey,
        string? MediaId,
        string? PreviewUrl,
        string Status,
        string? CompletedAt);

    private sealed record OrderV2PhotoTagResponse(
        string Kind,
        string Value);

    private sealed record OrderV2PlanningCalendarItemResponse(
        Guid OrderId,
        string OrderNumber,
        string ExecutionDate,
        string LocationLabel,
        string SpecialistLabel,
        string PartnerLabel,
        string BusinessStatus,
        string CalendarCompletenessStatus,
        bool EstimateProvided,
        bool SubcontractorAssigned,
        bool CrewReady);

    private sealed record OrderV2CoordinatorCroBoardResponse(
        List<OrderV2CoordinatorCroItemResponse> Rows,
        OrderV2CoordinatorCroSummaryResponse Summary);

    private sealed record OrderV2CoordinatorCroItemResponse(
        Guid OrderId,
        string OrderNumber,
        string ExecutionDate,
        string LocationLabel,
        string Status,
        string? QuantityKg);

    private sealed record OrderV2CoordinatorCroSummaryResponse(string TotalKg);

    private sealed record OrderV2ExecutorCompanyResponse(Guid AccountId, string CompanyName);

    private sealed record OrderV2PartnerResponse(
        Guid PartnerId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);

    private sealed record OrderV2PartnerListItemResponse(
        Guid PartnerId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);

    private sealed record OrderV2PartnerCreateResponse(
        Guid PartnerId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive,
        string GeneratedPassword);

    private sealed record OrderV2WarehousemanResponse(
        Guid WarehousemanId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);

    private sealed record OrderV2WarehousemanListItemResponse(
        Guid WarehousemanId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);

    private sealed record OrderV2WarehousemanCreateResponse(
        Guid WarehousemanId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive,
        string GeneratedPassword);

    private sealed record OrderV2DateAvailabilityResponse(
        string CurrentDate,
        string? SuggestedDate,
        List<string> DisabledDates,
        List<OrderV2DateAvailabilityReasonResponse> Reasons);

    private sealed record OrderV2DateAvailabilityReasonResponse(
        string Date,
        [property: JsonPropertyName("codes")] List<string> Codes);

    private sealed record OrderV2HistoryItemResponse(
        Guid HistoryEntryId,
        Guid OrderId,
        string EventType,
        string ActorRole,
        string OccurredAt);

    private sealed record OrderV2SubcontractorResponse(
        Guid SubcontractorId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);

    private sealed record OrderV2SubcontractorCreateResponse(
        Guid SubcontractorId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive,
        string GeneratedPassword);

    private sealed record GeneratedPasswordResponse(string GeneratedPassword);

    private sealed record OrderV2WorkerResponse(
        Guid WorkerId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive);

    private sealed record OrderV2WorkerCreateResponse(
        Guid WorkerId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        bool IsActive,
        string GeneratedPassword);

    private sealed record OrderV2ManagedUserResponse(
        Guid AccountId,
        string FirstName,
        string LastName,
        string Phone,
        string Email,
        string OrdersRole,
        bool IsActive);

    private sealed record ForemanPwaTaskListItemResponse(
        Guid OrderId,
        string OrderNumber,
        string OrderType,
        string ExecutionDate,
        string Location);

    private sealed record ForemanPwaTaskDetailResponse(
        Guid OrderId,
        string OrderNumber,
        string OrderType,
        string ExecutionDate,
        string Location,
        string? PartnerName,
        string? PartnerPhone);

    private sealed record PartnerPwaTasksListResponse(
        List<PartnerPwaTaskListItemResponse> Active,
        List<PartnerPwaTaskListItemResponse> Completed);

    private sealed record PartnerPwaTaskListItemResponse(
        Guid OrderId,
        string OrderNumber,
        string Address,
        string ListStatus,
        string? CompletedAt);

    private sealed record ApiErrorResponse(string Code, List<ApiFieldErrorResponse>? FieldErrors = null);
    private sealed record ApiFieldErrorResponse(string Field, string Message);
}


