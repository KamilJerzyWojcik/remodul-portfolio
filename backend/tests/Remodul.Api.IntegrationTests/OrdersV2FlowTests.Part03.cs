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
    public async Task Foreman_media_content_rejects_payloads_larger_than_limit_at_http_boundary()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var workerToken = await Login(seeded.WorkerLogin, "HASLO6");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var workerClient = CreateAuthedClient(workerToken);
        Guid workerId;

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var worker = await db.Set<OrderV2WorkerEntity>().SingleAsync(x => x.Email == seeded.WorkerLogin);
            workerId = worker.Id;
        }

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Uploadowa 9",
            sapNumber = "SAP-FOREMAN-UPLOAD-LIMIT",
            executionDate = "2026-03-20",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            estimatedAmount = "2100",
            foremanWorkerId = workerId,
            workerIds = new[] { workerId },
            subcontractorId = string.Empty,
        });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var initResponse = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-media/init",
            new
            {
                clientMediaId = "oversized-media",
                context = "before",
                objectId = (string?)null,
                shotKey = (string?)null,
                mime = "image/jpeg",
                size = (15 * 1024 * 1024) + 1,
                sha256 = (string?)null,
                mutationId = "init-oversized-media",
            });
        Assert.Equal(HttpStatusCode.BadRequest, initResponse.StatusCode);

        initResponse = await workerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-media/init",
            new
            {
                clientMediaId = "valid-media",
                context = "after",
                objectId = (string?)null,
                shotKey = (string?)null,
                mime = "image/jpeg",
                size = 15 * 1024 * 1024,
                sha256 = (string?)null,
                mutationId = "init-valid-media",
            });
        Assert.Equal(HttpStatusCode.OK, initResponse.StatusCode);
        var initPayload = await initResponse.Content.ReadFromJsonAsync<JsonObject>();
        var mediaId = initPayload?["mediaId"]?.GetValue<string>();
        Assert.False(string.IsNullOrWhiteSpace(mediaId));

        using var binary = new ByteArrayContent(new byte[(15 * 1024 * 1024) + 1]);
        binary.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");

        var uploadResponse = await workerClient.PutAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-media/{mediaId}/content",
            binary);

        Assert.Equal((HttpStatusCode)413, uploadResponse.StatusCode);
    }

    [Fact]
    public async Task Coordinator_settlement_stage_requires_workDocumentation_and_invoice_flag()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Walidacyjna 3",
            sapNumber = "SAP-VAL-SETTLEMENT-01",
            executionDate = "2026-03-20",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var settlementUpdate = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/WRealizacji",
            new
            {
                demolitionAmount = "1200",
            });

        Assert.Equal(HttpStatusCode.BadRequest, settlementUpdate.StatusCode);
        var payload = await settlementUpdate.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", payload.Code);
    }


    [Fact]
    public async Task Specialist_can_list_only_active_partners_and_include_inactive_for_management_view()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var inactivePartnerId = Guid.NewGuid();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            db.Set<AccountEntity>().Add(new AccountEntity
            {
                Id = inactivePartnerId,
                CompanyName = "Jan Nieaktywny",
                Login = $"partner_inactive_{Guid.NewGuid():N}@example.com",
                PasswordHash = "hash",
                Role = AccountRole.Client,
                Status = AccountStatus.Deactivated,
            });
            db.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
            {
                AccountId = inactivePartnerId,
                OrdersRole = "Partner",
                TenantAccountId = seeded.ClientTenantId,
                IsActive = false,
                CreatedAt = DateTimeOffset.UtcNow,
            });
            await db.SaveChangesAsync();
        }

        var activeOnlyResponse = await specialistClient.GetAsync("/api/orders-v2/partners");
        Assert.Equal(HttpStatusCode.OK, activeOnlyResponse.StatusCode);
        var activeOnly = await activeOnlyResponse.Content.ReadFromJsonAsync<List<OrderV2PartnerListItemResponse>>();
        Assert.NotNull(activeOnly);
        Assert.Single(activeOnly, x => x.PartnerId == seeded.PartnerId);
        Assert.DoesNotContain(activeOnly, x => x.PartnerId == inactivePartnerId);

        var includeInactiveResponse = await specialistClient.GetAsync("/api/orders-v2/partners?includeInactive=true");
        Assert.Equal(HttpStatusCode.OK, includeInactiveResponse.StatusCode);
        var withInactive = await includeInactiveResponse.Content.ReadFromJsonAsync<List<OrderV2PartnerListItemResponse>>();
        Assert.NotNull(withInactive);
        Assert.Contains(withInactive, x => x.PartnerId == seeded.PartnerId && x.IsActive);
        Assert.Contains(withInactive, x => x.PartnerId == inactivePartnerId && !x.IsActive);

        var createWithInactivePartner = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = inactivePartnerId,
            location = "Krakow, ul. Testowa 9",
            sapNumber = "SAP-INACTIVE-PARTNER",
            executionDate = "2026-03-15",
        });

        Assert.Equal(HttpStatusCode.Conflict, createWithInactivePartner.StatusCode);
        var payload = await createWithInactivePartner.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_PARTNER_INACTIVE", payload.Code);
    }


    [Fact]
    public async Task Specialist_can_create_partner_without_password_and_receives_generated_password()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createPartner = await specialistClient.PostAsJsonAsync("/api/orders-v2/partners", new
        {
            firstName = "Nowy",
            lastName = "Partner",
            phone = "+48 700 300 200",
            email = $"partner_generated_{Guid.NewGuid():N}@example.com",
        });

        Assert.Equal(HttpStatusCode.Created, createPartner.StatusCode);
        var createdPartner = await createPartner.Content.ReadFromJsonAsync<OrderV2PartnerCreateResponse>();
        Assert.NotNull(createdPartner);
        Assert.Equal("+48 700 300 200", createdPartner.Phone);
        Assert.False(string.IsNullOrWhiteSpace(createdPartner.GeneratedPassword));

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
        var partnerEntity = await db.Set<AccountEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == createdPartner.PartnerId);
        Assert.NotNull(partnerEntity);
        Assert.False(string.IsNullOrWhiteSpace(partnerEntity.PasswordHash));
        Assert.True(passwordHasher.VerifyHashedPassword(partnerEntity.PasswordHash, createdPartner.GeneratedPassword));

        var resetPartnerPassword = await specialistClient.PostAsync(
            $"/api/orders-v2/partners/{createdPartner.PartnerId}/reset-password",
            content: null);
        Assert.Equal(HttpStatusCode.OK, resetPartnerPassword.StatusCode);
        var resetPartnerPayload = await resetPartnerPassword.Content.ReadFromJsonAsync<GeneratedPasswordResponse>();
        Assert.NotNull(resetPartnerPayload);
        Assert.False(string.IsNullOrWhiteSpace(resetPartnerPayload.GeneratedPassword));

        var updatedPartnerEntity = await db.Set<AccountEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == createdPartner.PartnerId);
        Assert.NotNull(updatedPartnerEntity);
        Assert.False(passwordHasher.VerifyHashedPassword(updatedPartnerEntity.PasswordHash, createdPartner.GeneratedPassword));
        Assert.True(passwordHasher.VerifyHashedPassword(updatedPartnerEntity.PasswordHash, resetPartnerPayload.GeneratedPassword));
    }


    [Fact]
    public async Task Specialist_created_partner_can_login_and_sees_only_own_orders()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createPartner = await specialistClient.PostAsJsonAsync("/api/orders-v2/partners", new
        {
            firstName = "Mobilny",
            lastName = "Partner",
            phone = "+48 700 300 201",
            email = $"partner_mobile_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createPartner.StatusCode);

        var createdPartner = await createPartner.Content.ReadFromJsonAsync<OrderV2PartnerCreateResponse>();
        Assert.NotNull(createdPartner);
        Assert.False(string.IsNullOrWhiteSpace(createdPartner.GeneratedPassword));

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var linkedAccount = await db.Set<AccountEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Login == createdPartner.Email);
            Assert.NotNull(linkedAccount);
            Assert.Equal(AccountRole.Client, linkedAccount.Role);
            Assert.Equal(AccountStatus.Active, linkedAccount.Status);

            var actorProfile = await db.Set<OrderV2ActorProfileEntity>().AsNoTracking()
                .SingleOrDefaultAsync(x => x.AccountId == linkedAccount.Id);
            Assert.NotNull(actorProfile);
            Assert.Equal("Partner", actorProfile.OrdersRole);
            Assert.Equal(seeded.ClientTenantId, actorProfile.TenantAccountId);
            Assert.True(actorProfile.IsActive);
        }

        using var partnerSession = await _fixture.Factory.LoginAsCookieSession(
            createdPartner.Email,
            createdPartner.GeneratedPassword);
        Assert.Equal("Partner", partnerSession.OrdersRole);
        Assert.Equal(seeded.ClientTenantId, partnerSession.TenantAccountId);

        var ownOrderResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = createdPartner.PartnerId,
            location = "Warszawa, ul. Partnerowa 1",
            sapNumber = "SAP-PARTNER-OWN",
            executionDate = "2026-04-01",
        });
        Assert.Equal(HttpStatusCode.Created, ownOrderResponse.StatusCode);
        var ownOrder = await ownOrderResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(ownOrder);

        var foreignOrderResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Partnerowa 2",
            sapNumber = "SAP-PARTNER-FOREIGN",
            executionDate = "2026-04-02",
        });
        Assert.Equal(HttpStatusCode.Created, foreignOrderResponse.StatusCode);
        var foreignOrder = await foreignOrderResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(foreignOrder);

        var partnerClient = partnerSession.Client;
        var rows = await partnerClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(rows);
        var partnerOrder = Assert.Single(rows, x => x.OrderId == ownOrder.OrderId);
        Assert.Equal("Draft", partnerOrder.BusinessStatus);
        Assert.DoesNotContain(rows, x => x.OrderId == foreignOrder.OrderId);
    }


    [Fact]
    public async Task Specialist_can_list_only_active_warehousemen_and_include_inactive_for_management_view()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var inactiveWarehousemanId = Guid.NewGuid();

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            db.Set<AccountEntity>().Add(new AccountEntity
            {
                Id = inactiveWarehousemanId,
                CompanyName = "Magazynier Nieaktywny",
                Login = $"warehouseman_inactive_{Guid.NewGuid():N}@example.com",
                PasswordHash = "hash",
                Role = AccountRole.Client,
                Status = AccountStatus.Deactivated,
            });
            db.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
            {
                AccountId = inactiveWarehousemanId,
                OrdersRole = "Magazynier",
                TenantAccountId = seeded.ClientTenantId,
                IsActive = false,
                CreatedAt = DateTimeOffset.UtcNow,
            });
            await db.SaveChangesAsync();
        }

        var activeOnlyResponse = await specialistClient.GetAsync("/api/orders-v2/warehousemen");
        Assert.Equal(HttpStatusCode.OK, activeOnlyResponse.StatusCode);
        var activeOnly = await activeOnlyResponse.Content.ReadFromJsonAsync<List<OrderV2WarehousemanListItemResponse>>();
        Assert.NotNull(activeOnly);
        Assert.DoesNotContain(activeOnly, x => x.WarehousemanId == inactiveWarehousemanId);

        var includeInactiveResponse = await specialistClient.GetAsync("/api/orders-v2/warehousemen?includeInactive=true");
        Assert.Equal(HttpStatusCode.OK, includeInactiveResponse.StatusCode);
        var withInactive = await includeInactiveResponse.Content.ReadFromJsonAsync<List<OrderV2WarehousemanListItemResponse>>();
        Assert.NotNull(withInactive);
        Assert.Contains(withInactive, x => x.WarehousemanId == inactiveWarehousemanId && !x.IsActive);
    }


    [Fact]
    public async Task Specialist_can_create_warehouseman_without_password_receives_generated_password_and_login_routes_to_no_access()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createWarehouseman = await specialistClient.PostAsJsonAsync("/api/orders-v2/warehousemen", new
        {
            firstName = "Nowy",
            lastName = "Magazynier",
            phone = "+48 700 400 200",
            email = $"warehouseman_generated_{Guid.NewGuid():N}@example.com",
        });

        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var createdWarehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(createdWarehouseman);
        Assert.False(string.IsNullOrWhiteSpace(createdWarehouseman.GeneratedPassword));

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var linkedAccount = await db.Set<AccountEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Login == createdWarehouseman.Email);
            Assert.NotNull(linkedAccount);
            Assert.Equal(AccountRole.Client, linkedAccount.Role);
            Assert.Equal(AccountStatus.Active, linkedAccount.Status);
            Assert.False(string.IsNullOrWhiteSpace(linkedAccount.PasswordHash));
            Assert.True(passwordHasher.VerifyHashedPassword(linkedAccount.PasswordHash, createdWarehouseman.GeneratedPassword));

            var actorProfile = await db.Set<OrderV2ActorProfileEntity>().AsNoTracking()
                .SingleOrDefaultAsync(x => x.AccountId == linkedAccount.Id);
            Assert.NotNull(actorProfile);
            Assert.Equal("Magazynier", actorProfile.OrdersRole);
            Assert.Equal(seeded.ClientTenantId, actorProfile.TenantAccountId);
            Assert.True(actorProfile.IsActive);
        }

        var resetWarehousemanPassword = await specialistClient.PostAsync(
            $"/api/orders-v2/warehousemen/{createdWarehouseman.WarehousemanId}/reset-password",
            content: null);
        Assert.Equal(HttpStatusCode.OK, resetWarehousemanPassword.StatusCode);
        var resetWarehousemanPayload = await resetWarehousemanPassword.Content.ReadFromJsonAsync<GeneratedPasswordResponse>();
        Assert.NotNull(resetWarehousemanPayload);
        Assert.False(string.IsNullOrWhiteSpace(resetWarehousemanPayload.GeneratedPassword));

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var linkedAccount = await db.Set<AccountEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Login == createdWarehouseman.Email);
            Assert.NotNull(linkedAccount);
            Assert.False(passwordHasher.VerifyHashedPassword(linkedAccount.PasswordHash, createdWarehouseman.GeneratedPassword));
            Assert.True(passwordHasher.VerifyHashedPassword(linkedAccount.PasswordHash, resetWarehousemanPayload.GeneratedPassword));
        }

        using var warehousemanSession = await _fixture.Factory.LoginAsCookieSession(
            createdWarehouseman.Email,
            resetWarehousemanPayload.GeneratedPassword);
        Assert.Equal("Magazynier", warehousemanSession.OrdersRole);
        Assert.Equal(seeded.ClientTenantId, warehousemanSession.TenantAccountId);
    }


    [Fact]
    public async Task Seed_creates_partner_with_login_enabled_account_and_partner_role()
    {
        await ResetTestState();
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientOwnerLogin = $"client_owner_seed_{suffix}";
        var partnerEmail = $"partner_seed_{suffix}@example.com";
        var partnerPassword = "HASLO-PARTNER-SEED";

        var seedResponse = await _fixture.Client.PostAsJsonAsync("/api/test/seed", new
        {
            accounts = new object[]
            {
                new
                {
                    companyName = "Klient Seed Tenant",
                    login = clientOwnerLogin,
                    password = "HASLO-KLIENT-SEED",
                    role = "Client",
                    status = "Active",
                },
            },
            ordersV2Partners = new object[]
            {
                new
                {
                    id = Guid.NewGuid().ToString(),
                    clientLogin = clientOwnerLogin,
                    firstName = "Seed",
                    lastName = "Partner",
                    phone = "+48 700 111 333",
                    email = partnerEmail,
                    password = partnerPassword,
                    isActive = true,
                },
            },
        });
        seedResponse.EnsureSuccessStatusCode();

        var loginResponse = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = partnerEmail,
            password = partnerPassword,
        });
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        var loginPayload = await loginResponse.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(loginPayload);
        Assert.Equal("Partner", loginPayload.OrdersRole);
        Assert.NotNull(loginPayload.TenantAccountId);

        var adminToken = await Login("admin", "admin");
        using var adminClient = CreateAuthedClient(adminToken);
        var accounts = await adminClient.GetFromJsonAsync<List<AccountListItemResponse>>("/api/admin/accounts");
        Assert.NotNull(accounts);
        var clientOwner = Assert.Single(accounts, x => x.Login == clientOwnerLogin);
        Assert.Equal(clientOwner.AccountId, loginPayload.TenantAccountId);
    }


    [Fact]
    public async Task Exception_flow_requires_coordinator_decision_and_suppresses_penalty_after_approval()
    {
        await ResetTestState();
        await SetClock("2026-02-24");
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Wyjatkowa 7",
            sapNumber = "SAP-EX-1",
            executionDate = "2026-02-25",
            exceptionJustification = "Pilne zamkniecie lokalu",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);
        Assert.True(created.ExceptionMode);
        Assert.True(created.AwaitingExceptionDecision);

        var approve = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/exception-decision", new
        {
            decision = "Approved",
            reason = "Akceptacja trybu pilnego",
        });
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);

        var applyPenalty = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/ApplyPenalty72h", content: null);
        Assert.Equal(HttpStatusCode.Conflict, applyPenalty.StatusCode);
        var payload = await applyPenalty.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_TRANSITION_NOT_ALLOWED", payload.Code);
    }


    [Fact]
    public async Task Delegation_flow_assigns_subcontractor_and_allows_subcontractor_to_complete_crew()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Gdansk, ul. Morska 21",
            sapNumber = "SAP-DEL-1",
            executionDate = "2026-03-11",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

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
                Phone = "+48 700 111 222",
                Email = $"worker_{Guid.NewGuid():N}@example.com",
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow,
            });
            await workerDb.SaveChangesAsync();
        }

        var completeCrew = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment/complete",
            new
            {
                foremanWorkerId = workerId,
                workerIds = new[] { workerId },
            });
        Assert.Equal(HttpStatusCode.OK, completeCrew.StatusCode);
        var stateAfterCompletion = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(stateAfterCompletion);
        Assert.NotNull(stateAfterCompletion.StageData);
        Assert.NotNull(stateAfterCompletion.StageData.DataCollection);
        Assert.NotNull(stateAfterCompletion.StageData.DataCollection.CoordinatorCrew);
        Assert.Equal("Ala Monter", stateAfterCompletion.StageData.DataCollection.CoordinatorCrew.Foreman);
        Assert.Equal("Ala Monter", stateAfterCompletion.StageData.DataCollection.CoordinatorCrew.Workers);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var assignment = await db.Set<OrderV2SubcontractorAssignmentEntity>().AsNoTracking().SingleAsync(x => x.OrderId == created.OrderId);
        Assert.Equal("Completed", assignment.CrewStatus);
        Assert.NotNull(assignment.CrewCompletedAt);
        var completionHistory = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId && x.EventType == "CrewCompletedBySubcontractor")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync();
        Assert.NotNull(completionHistory);
        Assert.False(string.IsNullOrWhiteSpace(completionHistory.PayloadJson));

        using var completionPayloadJson = JsonDocument.Parse(completionHistory.PayloadJson!);
        var payloadRoot = completionPayloadJson.RootElement;
        Assert.Equal("Ala Monter", payloadRoot.GetProperty("foremanName").GetString());
        var workerNames = payloadRoot.GetProperty("workerNames").EnumerateArray().Select(x => x.GetString()).ToList();
        Assert.Contains("Ala Monter", workerNames);
    }


    [Fact]
    public async Task Subcontractor_can_submit_foreman_before_step_and_waits_for_coordinator_approval()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Gdynia, ul. Foreman 9",
            sapNumber = "SAP-FOREMAN-BEFORE-1",
            executionDate = "2026-03-17",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 551",
            email = $"foreman_before_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-submit-001"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-submit-002"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-submit-003"),
        };
        var beforeSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: "mut-before-submit-1"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var detailsAfterSubmit = await subcontractorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterSubmit);
        Assert.Equal("WRealizacji", detailsAfterSubmit.BusinessStatus);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", detailsAfterSubmit.ForemanWorkflowStatus);

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>($"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", workflow.ForemanWorkflowStatus);
        Assert.Equal("submitted", workflow.StepStatuses.Before);
        Assert.Equal("blocked", workflow.StepStatuses.During);
        Assert.Equal("blocked", workflow.StepStatuses.After);
        Assert.Equal("CheckStatus", workflow.NextAction);
        Assert.Equal("in_progress", workflow.ForemanCompletionState);
        Assert.NotNull(workflow.BeforePartnerConfirmation);
        Assert.Equal("pending", workflow.BeforePartnerConfirmation.Status);
        Assert.False(string.IsNullOrWhiteSpace(workflow.BeforePartnerConfirmation.SentAt));
        Assert.Null(workflow.BeforePartnerConfirmation.ConfirmedAt);
        Assert.NotNull(workflow.BeforeApproval);
        Assert.Equal("pending", workflow.BeforeApproval.State);
        Assert.False(string.IsNullOrWhiteSpace(workflow.BeforeApproval.SubmittedAt));
        Assert.Null(workflow.BeforeApproval.ApprovedAt);
        Assert.Null(workflow.BeforeApproval.ApprovedByRole);
        Assert.NotNull(workflow.WorkflowProgress);
        Assert.True(workflow.WorkflowProgress.Version > 0);
        Assert.Equal("before", workflow.WorkflowProgress.CurrentStep);
        Assert.NotNull(workflow.BeforePhotos);
        Assert.Equal(3, workflow.BeforePhotos!.Count);

        var status = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowStatusResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/status");
        Assert.NotNull(status);
        Assert.Equal("CheckStatus", status.NextAction);
        Assert.NotNull(status.BeforePartnerConfirmation);
        Assert.Equal("pending", status.BeforePartnerConfirmation.Status);
        Assert.False(string.IsNullOrWhiteSpace(status.BeforePartnerConfirmation.SentAt));
        Assert.Null(status.BeforePartnerConfirmation.ConfirmedAt);
        Assert.NotNull(status.BeforeApproval);
        Assert.Equal("pending", status.BeforeApproval.State);
        Assert.NotNull(status.WorkflowProgress);
        Assert.Equal("before", status.WorkflowProgress.CurrentStep);
        Assert.Equal("coordinator", status.WaitingOwner);
        Assert.Equal("Oczekiwanie na decyzje koordynatora dla kroku PRZED.", status.WaitingReason);
        Assert.Equal(120, status.WaitingSlaMinutes);
    }


    [Fact]
    public async Task Subcontractor_can_submit_foreman_after_step_and_order_enters_waiting_partner_state()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Sopot, ul. Etap Po 3",
            sapNumber = "SAP-FOREMAN-AFTER-1",
            executionDate = "2026-03-20",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 552",
            email = $"foreman_after_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-after-001"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-after-002"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-after-003"),
        };
        var beforeSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: "mut-before-submit-after-1"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Koordynator odblokowuje krok W_TRAKCIE",
                mutationId = "mut-before-approved-after-1",
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var objectCreate = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = "obj-after-001",
                name = "Agregat po demontazu",
                mutationId = "mut-during-object-after-1",
            });
        Assert.Equal(HttpStatusCode.OK, objectCreate.StatusCode);

        var frontPhoto = await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "during", "during-front-001", "obj-after-001", "front");
        var leftPhoto = await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "during", "during-left-001", "obj-after-001", "left");
        var rightPhoto = await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "during", "during-right-001", "obj-after-001", "right");
        var backPhoto = await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "during", "during-back-001", "obj-after-001", "back");

        foreach (var item in new[]
                 {
                     (ShotKey: "front", Photo: frontPhoto),
                     (ShotKey: "left", Photo: leftPhoto),
                     (ShotKey: "right", Photo: rightPhoto),
                     (ShotKey: "back", Photo: backPhoto),
                 })
        {
            var shotSubmit = await subcontractorClient.PutAsJsonAsync(
                $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/during/objects/obj-after-001/shots/{item.ShotKey}",
                new
                {
                    clientPhotoId = item.Photo.ClientMediaId,
                    mediaId = item.Photo.MediaId,
                    mutationId = $"mut-during-{item.ShotKey}-after-1",
                });
            Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);
        }

        var completeDuring = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        "obj-after-001",
                        new DuringPhotoRefPayload(frontPhoto.ClientMediaId, frontPhoto.MediaId),
                        new DuringPhotoRefPayload(leftPhoto.ClientMediaId, leftPhoto.MediaId),
                        new DuringPhotoRefPayload(rightPhoto.ClientMediaId, rightPhoto.MediaId),
                        new DuringPhotoRefPayload(backPhoto.ClientMediaId, backPhoto.MediaId))
                ],
                mutationId: "mut-during-complete-after-1"));
        Assert.Equal(HttpStatusCode.OK, completeDuring.StatusCode);

        var afterPhotos = new[]
        {
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "after", "after-submit-001"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "after", "after-submit-002"),
        };
        var afterSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/after/submit",
            CreateAfterSubmitRequest(afterPhotos, mutationId: "mut-after-submit-1"));
        Assert.Equal(HttpStatusCode.OK, afterSubmit.StatusCode);

        var detailsAfterSubmit = await subcontractorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterSubmit);
        Assert.Equal("WRealizacji", detailsAfterSubmit.BusinessStatus);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", detailsAfterSubmit.ForemanWorkflowStatus);

        var list = await subcontractorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(list);
        var row = Assert.Single(list, x => x.OrderId == created.OrderId);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", row.ForemanWorkflowStatus);

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>($"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", workflow.ForemanWorkflowStatus);
        Assert.Equal("done", workflow.StepStatuses.Before);
        Assert.Equal("done", workflow.StepStatuses.During);
        Assert.Equal("submitted", workflow.StepStatuses.After);
        Assert.Equal("CheckStatus", workflow.NextAction);
        Assert.Equal("in_progress", workflow.ForemanCompletionState);
        Assert.NotNull(workflow.AfterPhotos);
        Assert.Equal(2, workflow.AfterPhotos!.Count);
    }

    [Fact]
    public async Task After_partner_confirmation_stays_pending_until_partner_explicitly_confirms_even_after_foreman_finishes_work()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Sopot, ul. PRZED Pending 9",
            sapNumber = "SAP-FOREMAN-BEFORE-PENDING-1",
            executionDate = "2026-03-21",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 562",
            email = $"foreman_before_pending_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        await CompleteForemanBeforeStep(
            subcontractorClient,
            coordinatorClient,
            created.OrderId,
            "mut-before-pending");

        await CompleteForemanDuringStep(
            subcontractorClient,
            created.OrderId,
            objectId: "obj-before-pending-001",
            mutationPrefix: "mut-before-pending");

        var afterPhotos = new[]
        {
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "after", "after-before-pending-001"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "after", "after-before-pending-002"),
        };
        var afterSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/after/submit",
            CreateAfterSubmitRequest(afterPhotos, mutationId: "mut-after-submit-before-pending-1"));
        Assert.Equal(HttpStatusCode.OK, afterSubmit.StatusCode);

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("in_progress", workflow.ForemanCompletionState);
        Assert.NotNull(workflow.BeforePartnerConfirmation);
        Assert.Equal("confirmed", workflow.BeforePartnerConfirmation.Status);
        Assert.False(string.IsNullOrWhiteSpace(workflow.BeforePartnerConfirmation.SentAt));
        Assert.False(string.IsNullOrWhiteSpace(workflow.BeforePartnerConfirmation.ConfirmedAt));
        Assert.NotNull(workflow.AfterPartnerConfirmation);
        Assert.Equal("pending", workflow.AfterPartnerConfirmation.Status);
        Assert.False(string.IsNullOrWhiteSpace(workflow.AfterPartnerConfirmation.SentAt));
        Assert.Null(workflow.AfterPartnerConfirmation.ConfirmedAt);

        var status = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowStatusResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/status");
        Assert.NotNull(status);
        Assert.NotNull(status.BeforePartnerConfirmation);
        Assert.Equal("confirmed", status.BeforePartnerConfirmation.Status);
        Assert.False(string.IsNullOrWhiteSpace(status.BeforePartnerConfirmation.SentAt));
        Assert.False(string.IsNullOrWhiteSpace(status.BeforePartnerConfirmation.ConfirmedAt));
        Assert.NotNull(status.AfterPartnerConfirmation);
        Assert.Equal("pending", status.AfterPartnerConfirmation.Status);
        Assert.False(string.IsNullOrWhiteSpace(status.AfterPartnerConfirmation.SentAt));
        Assert.Null(status.AfterPartnerConfirmation.ConfirmedAt);
    }

    [Fact]
    public async Task Subcontractor_can_report_towar_issue_and_order_enters_suspended_state()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Bydgoszcz, ul. Problemowa 5",
            sapNumber = "SAP-FOREMAN-ISSUE-1",
            executionDate = "2026-03-22",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 553",
            email = $"foreman_issue_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecutionMedia = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecutionMedia.StatusCode);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(
                subcontractorClient,
                created.OrderId,
                clientMediaId: "photo-before-501-a",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet",
                additionalTags: []),
            await UploadCompletedForemanMedia(
                subcontractorClient,
                created.OrderId,
                clientMediaId: "photo-before-501-b",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet",
                additionalTags: []),
            await UploadCompletedForemanMedia(
                subcontractorClient,
                created.OrderId,
                clientMediaId: "photo-before-501-c",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet",
                additionalTags: []),
        };

        var beforeSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: "mut-before-submit-501"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Koordynator zatwierdza zdjecia przed zgloszeniem problemu z towarem",
                mutationId = $"mut-before-approve-issue-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var reportIssue = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/issues/towar",
            new
            {
                photosCount = 1,
                note = "Towar nie zostal usuniety przez klienta",
                mutationId = Guid.NewGuid().ToString("N"),
            });
        Assert.Equal(HttpStatusCode.OK, reportIssue.StatusCode);

        var detailsAfterIssue = await subcontractorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterIssue);
        Assert.Equal("WRealizacji", detailsAfterIssue.BusinessStatus);
        Assert.Equal("WSTRZYMANE", detailsAfterIssue.ForemanWorkflowStatus);

        var list = await subcontractorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(list);
        var row = Assert.Single(list, x => x.OrderId == created.OrderId);
        Assert.Equal("WSTRZYMANE", row.ForemanWorkflowStatus);

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>($"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("WSTRZYMANE", workflow.ForemanWorkflowStatus);
        Assert.Equal("done", workflow.StepStatuses.Before);
        Assert.Equal("blocked", workflow.StepStatuses.During);
        Assert.Equal("blocked", workflow.StepStatuses.After);
        Assert.Equal("CheckStatus", workflow.NextAction);
    }

    [Fact]
    public async Task Coordinator_can_decide_foreman_after_submission_and_clear_waiting_status()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        string partnerLogin;
        const string partnerPassword = "HASLO-PARTNER";

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var partnerAccount = await db.Set<AccountEntity>().SingleAsync(x => x.Id == seeded.PartnerId);
            partnerLogin = partnerAccount.Login;
            partnerAccount.PasswordHash = passwordHasher.HashPassword(partnerPassword);
            await db.SaveChangesAsync();
        }

        var partnerToken = await Login(partnerLogin, partnerPassword);

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Bydgoszcz, ul. Partnerska 7",
            sapNumber = $"SAP-FOREMAN-PARTNER-DECISION-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate = "2026-05-25",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 553",
            email = $"foreman_partner_decision_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var seedPendingAfter = await _fixture.Client.PostAsync(
            $"/api/test/orders-v2/orders/{created.OrderId}/seed-deferred-foreman-cro-work-documentation",
            content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingAfter.StatusCode);

        var waitingStatus = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowStatusResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/status");
        Assert.NotNull(waitingStatus);
        Assert.Equal("OCZEKUJE_AKCEPTACJI_KOORDYNATORA", waitingStatus.ForemanWorkflowStatus);
        Assert.Equal("in_progress", waitingStatus.ForemanCompletionState);
        Assert.Equal("coordinator", waitingStatus.WaitingOwner);
        Assert.Equal("Oczekiwanie na decyzje koordynatora dla kroku PO.", waitingStatus.WaitingReason);
        Assert.Equal(120, waitingStatus.WaitingSlaMinutes);

        var mutationId = $"coordinator-decision-{Guid.NewGuid():N}";
        var decisionResponse = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/after/decision",
            new
            {
                decision = "approved",
                note = "Akceptacja koordynatora",
                mutationId,
            });
        Assert.Equal(HttpStatusCode.OK, decisionResponse.StatusCode);

        var duplicateDecisionResponse = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/after/decision",
            new
            {
                decision = "approved",
                note = "Akceptacja koordynatora",
                mutationId,
            });
        Assert.Equal(HttpStatusCode.OK, duplicateDecisionResponse.StatusCode);

        var detailsAfterDecision = await subcontractorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterDecision);
        Assert.Equal("W_REALIZACJI", detailsAfterDecision.ForemanWorkflowStatus);

        var statusAfterDecision = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowStatusResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/status");
        Assert.NotNull(statusAfterDecision);
        Assert.Equal("W_REALIZACJI", statusAfterDecision.ForemanWorkflowStatus);
        Assert.Equal("FinalizeAfter", statusAfterDecision.NextAction);
        Assert.Null(statusAfterDecision.WaitingOwner);
        Assert.Null(statusAfterDecision.WaitingReason);
        Assert.Null(statusAfterDecision.WaitingSlaMinutes);

        var workflowAfterDecision = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfterDecision);
        Assert.Equal("confirmed", workflowAfterDecision.AfterPartnerConfirmation.Status);
        Assert.Equal("done", workflowAfterDecision.StepStatuses.Before);
        Assert.Equal("done", workflowAfterDecision.StepStatuses.During);
        Assert.Equal("confirmed", workflowAfterDecision.StepStatuses.After);
        Assert.Equal("after", workflowAfterDecision.WorkflowProgress.CurrentStep);
        Assert.Equal("FinalizeAfter", workflowAfterDecision.NextAction);

        var finalizeResponse = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/finalize",
            new
            {
                mutationId = $"finalize-after-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, finalizeResponse.StatusCode);

        var detailsAfterFinalize = await subcontractorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterFinalize);
        Assert.Equal("ZAMKNIETA", detailsAfterFinalize.ForemanWorkflowStatus);

        var statusAfterFinalize = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowStatusResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/status");
        Assert.NotNull(statusAfterFinalize);
        Assert.Equal("ZAMKNIETA", statusAfterFinalize.ForemanWorkflowStatus);
        Assert.Equal("done", statusAfterFinalize.ForemanCompletionState);
        Assert.Equal("ReturnToList", statusAfterFinalize.NextAction);

        await using var historyScope = _fixture.Factory.Services.CreateAsyncScope();
        var historyDb = historyScope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var decisionEvents = await historyDb.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId && x.EventType == "ForemanAfterPartnerDecided")
            .Where(x => x.PayloadJson != null && x.PayloadJson.Contains(mutationId))
            .ToListAsync();
        Assert.Single(decisionEvents);
    }

    [Fact]
    public async Task Partner_can_confirm_foreman_before_after_before_submission()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 2, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        string partnerLogin;
        const string partnerPassword = "HASLO-PARTNER-BEFORE";

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var partnerAccount = await db.Set<AccountEntity>().SingleAsync(x => x.Id == seeded.PartnerId);
            partnerLogin = partnerAccount.Login;
            partnerAccount.PasswordHash = passwordHasher.HashPassword(partnerPassword);
            await db.SaveChangesAsync();
        }

        var partnerToken = await Login(partnerLogin, partnerPassword);

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);
        using var partnerClient = CreateAuthedClient(partnerToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Bydgoszcz, ul. Partner PRZED 11",
            sapNumber = "SAP-FOREMAN-BEFORE-CONFIRM-1",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 563",
            email = $"foreman_before_confirm_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(
                subcontractorClient,
                created.OrderId,
                clientMediaId: "photo-before-during-501-a",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet",
                additionalTags: []),
            await UploadCompletedForemanMedia(
                subcontractorClient,
                created.OrderId,
                clientMediaId: "photo-before-during-501-b",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet",
                additionalTags: []),
            await UploadCompletedForemanMedia(
                subcontractorClient,
                created.OrderId,
                clientMediaId: "photo-before-during-501-c",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet",
                additionalTags: []),
        };

        var beforeSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: "mut-before-submit-during-501"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var mutationId = $"partner-before-decision-{Guid.NewGuid():N}";
        var decisionResponse = await partnerClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Partner potwierdza zdjecia PRZED",
                mutationId,
            });
        Assert.Equal(HttpStatusCode.OK, decisionResponse.StatusCode);

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("W_REALIZACJI", workflow.ForemanWorkflowStatus);
        Assert.Equal("in_progress", workflow.ForemanCompletionState);
        Assert.Equal("done", workflow.StepStatuses.Before);
        Assert.Equal("in_progress", workflow.StepStatuses.During);
        Assert.Equal("blocked", workflow.StepStatuses.After);
        Assert.Equal("ContinueDuring", workflow.NextAction);
        Assert.NotNull(workflow.BeforePartnerConfirmation);
        Assert.Equal("confirmed", workflow.BeforePartnerConfirmation.Status);
        Assert.False(string.IsNullOrWhiteSpace(workflow.BeforePartnerConfirmation.SentAt));
        Assert.False(string.IsNullOrWhiteSpace(workflow.BeforePartnerConfirmation.ConfirmedAt));
        Assert.NotNull(workflow.BeforeApproval);
        Assert.Equal("approved", workflow.BeforeApproval.State);
        Assert.Equal("Partner", workflow.BeforeApproval.ApprovedByRole);
        Assert.False(string.IsNullOrWhiteSpace(workflow.BeforeApproval.ApprovedAt));
        Assert.NotNull(workflow.WorkflowProgress);
        Assert.Equal("during", workflow.WorkflowProgress.CurrentStep);

        var status = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowStatusResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/status");
        Assert.NotNull(status);
        Assert.Equal("W_REALIZACJI", status.ForemanWorkflowStatus);
        Assert.Equal("ContinueDuring", status.NextAction);
        Assert.NotNull(status.BeforePartnerConfirmation);
        Assert.Equal("confirmed", status.BeforePartnerConfirmation.Status);
        Assert.False(string.IsNullOrWhiteSpace(status.BeforePartnerConfirmation.ConfirmedAt));
        Assert.NotNull(status.BeforeApproval);
        Assert.Equal("approved", status.BeforeApproval.State);
        Assert.Equal("Partner", status.BeforeApproval.ApprovedByRole);
        Assert.NotNull(status.WorkflowProgress);
        Assert.Equal("during", status.WorkflowProgress.CurrentStep);
        Assert.Null(status.WaitingOwner);
        Assert.Null(status.WaitingReason);
        Assert.Null(status.WaitingSlaMinutes);
    }

    [Fact]
    public async Task Coordinator_can_reject_or_approve_foreman_after_submission()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Bydgoszcz, ul. Partnerska 8",
            sapNumber = $"SAP-FOREMAN-PARTNER-DECISION-{Guid.NewGuid():N}".ToUpperInvariant(),
            executionDate = "2026-05-25",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 563",
            email = $"foreman_after_coordinator_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinator = await coordinatorClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
        {
            estimatedAmount = "2000",
            foremanWorkerId = worker.WorkerId,
            workerIds = new[] { worker.WorkerId },
            subcontractorId = string.Empty,
        });
        Assert.Equal(HttpStatusCode.OK, updateCoordinator.StatusCode);

        var assignSubcontractor = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment",
            new { subcontractorId = seeded.SubcontractorId });
        Assert.Equal(HttpStatusCode.OK, assignSubcontractor.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var seedPendingWorkDocumentation = await _fixture.Client.PostAsync($"/api/test/orders-v2/orders/{created.OrderId}/seed-deferred-foreman-cro-work-documentation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, seedPendingWorkDocumentation.StatusCode);

        var rejectResponse = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/after/decision",
            new
            {
                decision = "rejected",
                note = "Zdjecia nie pokazuja lokalu po demontazu",
                mutationId = $"reject-after-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, rejectResponse.StatusCode);

        var workflowAfterReject = await coordinatorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfterReject);
        Assert.NotNull(workflowAfterReject.AfterPartnerConfirmation);
        Assert.NotEmpty(workflowAfterReject.AfterAttempts);
        Assert.Equal("rejected", workflowAfterReject.LatestAfterAttempt?.Status);
        Assert.Equal("rejected", workflowAfterReject.AfterPartnerConfirmation.Status);
        Assert.Equal("Zdjecia nie pokazuja lokalu po demontazu", workflowAfterReject.AfterPartnerConfirmation.DecisionNote);
        Assert.Equal("in_progress", workflowAfterReject.StepStatuses.After);

        Assert.NotNull(workflowAfterReject.AfterPhotos);
        Assert.Equal(2, workflowAfterReject.AfterPhotos!.Count);
        var replacedPhoto = workflowAfterReject.AfterPhotos[0];
        Assert.False(string.IsNullOrWhiteSpace(replacedPhoto.ClientMediaId));
        var keptPhoto = workflowAfterReject.AfterPhotos[1];
        Assert.False(string.IsNullOrWhiteSpace(keptPhoto.ClientMediaId));
        var replacementPhoto = await UploadInitializedForemanMedia(
            subcontractorClient,
            created.OrderId,
            "after",
            $"after-replacement-{Guid.NewGuid():N}");
        var completeReplacement = await CompleteForemanMediaReplacement(
            subcontractorClient,
            created.OrderId,
            replacementPhoto.MediaId,
            replacedPhoto.MediaId,
            $"replace-after-{Guid.NewGuid():N}");
        Assert.Equal(HttpStatusCode.OK, completeReplacement.StatusCode);

        var resubmitAfter = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/after/submit",
            CreateAfterSubmitRequest(
                new[]
                {
                    new UploadedForemanMedia(
                        keptPhoto.MediaId,
                        keptPhoto.ClientMediaId!,
                        "after",
                        null,
                        null),
                    replacementPhoto,
                },
                mutationId: $"resubmit-after-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, resubmitAfter.StatusCode);

        var workflowAfterResubmit = await coordinatorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfterResubmit);
        Assert.NotNull(workflowAfterResubmit.AfterPartnerConfirmation);
        Assert.Equal("pending", workflowAfterResubmit.AfterPartnerConfirmation.Status);
        Assert.Equal("pending", workflowAfterResubmit.LatestAfterAttempt?.Status);
        Assert.NotNull(workflowAfterResubmit.AfterPhotos);
        Assert.Contains(workflowAfterResubmit.AfterPhotos!, photo => photo.MediaId == replacementPhoto.MediaId);
        Assert.DoesNotContain(workflowAfterResubmit.AfterPhotos!, photo => photo.MediaId == replacedPhoto.MediaId);

        var approveResponse = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/after/decision",
            new
            {
                decision = "approved",
                note = "Koordynator zatwierdza PO",
                mutationId = $"approve-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, approveResponse.StatusCode);

        var detailsAfterDecision = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterDecision);
        Assert.Equal("W_REALIZACJI", detailsAfterDecision.ForemanWorkflowStatus);
    }

    [Fact]
    public async Task Coordinator_can_confirm_foreman_before_submission_and_workflow_status_reports_confirmed()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Bydgoszcz, ul. PRZED Permissions 12",
            sapNumber = "SAP-FOREMAN-BEFORE-DECISION-2",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 564",
            email = $"coordinator_before_confirm_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-reject-001"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-reject-002"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-reject-003"),
        };
        var beforeSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: $"submit-before-reject-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var decisionResponse = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Koordynator potwierdza zdjecia PRZED",
                mutationId = $"coordinator-before-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, decisionResponse.StatusCode);

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("done", workflow.StepStatuses.Before);
        Assert.Equal("in_progress", workflow.StepStatuses.During);
        Assert.NotNull(workflow.BeforeApproval);
        Assert.Equal("approved", workflow.BeforeApproval.State);
        Assert.Equal("Koordynator", workflow.BeforeApproval.ApprovedByRole);
        Assert.NotNull(workflow.WorkflowProgress);
        Assert.Equal("during", workflow.WorkflowProgress.CurrentStep);
    }

    [Fact]
    public async Task Coordinator_can_reject_foreman_before_submission_and_return_it_to_correction()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Bydgoszcz, ul. PRZED Reject 12",
            sapNumber = "SAP-FOREMAN-BEFORE-REJECT-2",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 565",
            email = $"coordinator_before_reject_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-reject-001"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-reject-002"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-reject-003"),
        };
        var beforeSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: $"submit-before-reject-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var decisionResponse = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "rejected",
                note = "Dodaj wyrazniejsze zdjecie wejscia",
                mutationId = $"reject-before-{Guid.NewGuid():N}",
            });
        Assert.Equal(HttpStatusCode.OK, decisionResponse.StatusCode);

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("W_REALIZACJI", workflow.ForemanWorkflowStatus);
        Assert.Equal("in_progress", workflow.ForemanCompletionState);
        Assert.Equal("in_progress", workflow.StepStatuses.Before);
        Assert.Equal("blocked", workflow.StepStatuses.During);
        Assert.Equal("blocked", workflow.StepStatuses.After);
        Assert.Equal("OpenBefore", workflow.NextAction);
        Assert.NotNull(workflow.BeforePartnerConfirmation);
        Assert.Equal("rejected", workflow.BeforePartnerConfirmation.Status);
        Assert.Equal("Dodaj wyrazniejsze zdjecie wejscia", workflow.BeforePartnerConfirmation.DecisionNote);
        Assert.NotNull(workflow.BeforeApproval);
        Assert.Equal("rejected", workflow.BeforeApproval.State);
        Assert.Null(workflow.BeforeApproval.ApprovedByRole);
        Assert.Null(workflow.BeforeApproval.ApprovedAt);
        Assert.NotNull(workflow.BeforeDraft);
        Assert.Equal("rejected_resubmission", workflow.BeforeDraft.Status);
    }

    [Fact]
    public async Task Subcontractor_requires_completed_media_before_during_shot_and_during_completion()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. During 8",
            sapNumber = "SAP-FOREMAN-DURING-1",
            executionDate = "2026-03-23",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 554",
            email = $"foreman_during_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution", content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-during-001"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-during-002"),
            await UploadCompletedForemanMedia(subcontractorClient, created.OrderId, "before", "before-during-003"),
        };
        var beforeSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: "mut-before-submit-during-1"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var approveBefore = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/decision",
            new
            {
                decision = "approved",
                note = "Koordynator odblokowuje krok W_TRAKCIE",
                mutationId = "mut-before-approved-1",
            });
        Assert.Equal(HttpStatusCode.OK, approveBefore.StatusCode);

        var objectMutationId = "mut-during-object-1";
        var objectCreate = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = "obj-001",
                name = "Agregat A",
                mutationId = objectMutationId,
            });
        Assert.Equal(HttpStatusCode.OK, objectCreate.StatusCode);

        var objectCreateDuplicate = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = "obj-001",
                name = "Agregat A",
                mutationId = objectMutationId,
            });
        Assert.Equal(HttpStatusCode.OK, objectCreateDuplicate.StatusCode);

        var shotMutationId = "mut-during-shot-1";
        var shotSubmit = await subcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/during/objects/obj-001/shots/front",
            new
            {
                clientPhotoId = "photo-local-001",
                mutationId = shotMutationId,
            });
        Assert.Equal(HttpStatusCode.Conflict, shotSubmit.StatusCode);

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>($"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.Equal("W_REALIZACJI", workflow.ForemanWorkflowStatus);
        Assert.Equal("in_progress", workflow.StepStatuses.During);

        var completeDuring = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/during/complete",
            CreateDuringCompleteRequest(
                [
                    new DuringObjectSnapshotPayload(
                        "obj-001",
                        new DuringPhotoRefPayload("photo-local-001", null),
                        new DuringPhotoRefPayload(null, null),
                        new DuringPhotoRefPayload(null, null),
                        new DuringPhotoRefPayload(null, null))
                ],
                mutationId: "mut-during-complete-missing-media"));
        Assert.Equal(HttpStatusCode.Conflict, completeDuring.StatusCode);

        var workflowAfterDuringComplete = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfterDuringComplete);
        Assert.Equal("in_progress", workflowAfterDuringComplete.StepStatuses.During);
        Assert.Equal("blocked", workflowAfterDuringComplete.StepStatuses.After);
        Assert.NotNull(workflowAfterDuringComplete.WorkflowProgress);
        Assert.Equal("during", workflowAfterDuringComplete.WorkflowProgress.CurrentStep);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId)
            .ToListAsync();

        var objectEvents = history
            .Where(x => x.EventType == "ForemanDuringObjectUpserted" && x.PayloadJson is not null && x.PayloadJson.Contains(objectMutationId, StringComparison.Ordinal))
            .ToList();
        Assert.Single(objectEvents);

        var shotEvents = history
            .Where(x => x.EventType == "ForemanDuringShotUpserted" && x.PayloadJson is not null && x.PayloadJson.Contains(shotMutationId, StringComparison.Ordinal))
            .ToList();
        Assert.Empty(shotEvents);
    }

    [Fact]
    public async Task Subcontractor_can_upload_foreman_media_and_link_it_with_during_shot()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Media 12",
            sapNumber = "SAP-901",
            executionDate = "2026-03-23",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 556",
            email = $"foreman_media_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecutionMediaUpload = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecutionMediaUpload.StatusCode);

        var beforePhotos = new[]
        {
            await UploadCompletedForemanMedia(
                subcontractorClient,
                created.OrderId,
                clientMediaId: "photo-before-during-shot-501-a",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet"),
            await UploadCompletedForemanMedia(
                subcontractorClient,
                created.OrderId,
                clientMediaId: "photo-before-during-shot-501-b",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet"),
            await UploadCompletedForemanMedia(
                subcontractorClient,
                created.OrderId,
                clientMediaId: "photo-before-during-shot-501-c",
                context: "before",
                tagKind: "preset",
                tagValue: "sprzet"),
        };

        var beforeSubmit = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/before/submit",
            CreateBeforeSubmitRequest(beforePhotos, mutationId: "mut-before-submit-during-shot-501"));
        Assert.Equal(HttpStatusCode.OK, beforeSubmit.StatusCode);

        var initMutationId = "mut-media-init-1";
        var initMedia = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-media/init",
            new
            {
                clientMediaId = "photo-local-501",
                context = "during",
                objectId = "obj-501",
                shotKey = "front",
                mime = "image/jpeg",
                size = 6,
                sha256 = (string?)null,
                mutationId = initMutationId,
            });
        Assert.Equal(HttpStatusCode.OK, initMedia.StatusCode);

        var initPayload = await initMedia.Content.ReadFromJsonAsync<JsonObject>();
        var mediaId = initPayload?["mediaId"]?.GetValue<string>();
        Assert.False(string.IsNullOrWhiteSpace(mediaId));

        var initMediaDuplicate = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-media/init",
            new
            {
                clientMediaId = "photo-local-501",
                context = "during",
                objectId = "obj-501",
                shotKey = "front",
                mime = "image/jpeg",
                size = 6,
                sha256 = (string?)null,
                mutationId = initMutationId,
            });
        Assert.Equal(HttpStatusCode.OK, initMediaDuplicate.StatusCode);
        var initDuplicatePayload = await initMediaDuplicate.Content.ReadFromJsonAsync<JsonObject>();
        Assert.Equal(mediaId, initDuplicatePayload?["mediaId"]?.GetValue<string>());

        using (var binary = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]))
        {
            binary.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
            var upload = await subcontractorClient.PutAsync(
                $"/api/orders-v2/orders/{created.OrderId}/foreman-media/{mediaId}/content",
                binary);
            Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        }

        var completeMutationId = "mut-media-complete-1";
        var complete = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-media/{mediaId}/complete",
            new
            {
                mutationId = completeMutationId,
                tagKind = "preset",
                tagValue = "sprzet",
                additionalTags = new[]
                {
                    new { kind = "preset", value = "sala" },
                    new { kind = "custom", value = "Rampa" },
                },
            });
        Assert.Equal(HttpStatusCode.OK, complete.StatusCode);

        var objectUpsert = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = "obj-501",
                name = "Agregat z media",
                mutationId = "mut-during-object-501",
            });
        Assert.Equal(HttpStatusCode.OK, objectUpsert.StatusCode);

        var shotSubmit = await subcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/during/objects/obj-501/shots/front",
            new
            {
                clientPhotoId = "photo-local-501",
                mediaId,
                mutationId = "mut-during-shot-501",
            });
        Assert.Equal(HttpStatusCode.OK, shotSubmit.StatusCode);

        var workflowAfterMedia = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfterMedia);
        Assert.NotNull(workflowAfterMedia.MediaSummary);
        Assert.NotNull(workflowAfterMedia.BeforePhotos);
        Assert.NotNull(workflowAfterMedia.DuringObjects);
        Assert.Equal(3, workflowAfterMedia.BeforePhotos!.Count);
        Assert.Equal(4, workflowAfterMedia.MediaSummary.Total);
        Assert.Equal(3, workflowAfterMedia.MediaSummary.Before);
        Assert.Equal(1, workflowAfterMedia.MediaSummary.During);
        Assert.Equal(0, workflowAfterMedia.MediaSummary.After);
        Assert.Equal(0, workflowAfterMedia.MediaSummary.IssueTowar);
        Assert.Equal(0, workflowAfterMedia.MediaSummary.IssueScope);
        Assert.NotNull(workflowAfterMedia.MediaSummary.Latest);
        var latestMedia = Assert.Single(workflowAfterMedia.MediaSummary.Latest!, item => item.MediaId == mediaId);
        Assert.Equal(mediaId, latestMedia.MediaId);
        Assert.Equal("during", latestMedia.Context);
        Assert.Equal("obj-501", latestMedia.ObjectId);
        Assert.Equal("front", latestMedia.ShotKey);
        Assert.Equal("photo-local-501", latestMedia.ClientMediaId);
        Assert.Equal("preset", latestMedia.TagKind);
        Assert.Equal("sprzet", latestMedia.TagValue);
        Assert.NotNull(latestMedia.AdditionalTags);
        Assert.Collection(
            latestMedia.AdditionalTags!,
            item =>
            {
                Assert.Equal("preset", item.Kind);
                Assert.Equal("sala", item.Value);
            },
            item =>
            {
                Assert.Equal("custom", item.Kind);
                Assert.Equal("Rampa", item.Value);
            });
        Assert.Equal("image/jpeg", latestMedia.ContentType);
        Assert.Equal(6, latestMedia.Size);
        var duringObject = Assert.Single(workflowAfterMedia.DuringObjects!);
        Assert.Equal("obj-501", duringObject.ObjectId);
        Assert.Equal("Agregat z media", duringObject.Name);
        Assert.NotNull(duringObject.Shots);
        Assert.Equal("done", duringObject.Shots.Front.Status);
        Assert.Equal(mediaId, duringObject.Shots.Front.MediaId);
        Assert.Equal("photo-local-501", duringObject.Shots.Front.ClientMediaId);
        Assert.Equal(latestMedia.PreviewUrl, duringObject.Shots.Front.PreviewUrl);
        Assert.Contains("/02-during/obj-501/front/", duringObject.Shots.Front.StoredPath ?? string.Empty, StringComparison.Ordinal);
        Assert.Equal("missing", duringObject.Shots.Left.Status);
        Assert.Null(duringObject.Shots.Left.MediaId);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId)
            .ToListAsync();

        var initEvents = history
            .Where(x => x.EventType == "ForemanMediaInitRequested" && x.PayloadJson is not null && x.PayloadJson.Contains(initMutationId, StringComparison.Ordinal))
            .ToList();
        Assert.Single(initEvents);

        var uploadEvents = history
            .Where(x => x.EventType == "ForemanMediaContentUploaded" && x.PayloadJson is not null && x.PayloadJson.Contains(mediaId!, StringComparison.Ordinal))
            .ToList();
        Assert.Single(uploadEvents);

        var completeEvents = history
            .Where(x => x.EventType == "ForemanMediaCompleted" && x.PayloadJson is not null && x.PayloadJson.Contains(completeMutationId, StringComparison.Ordinal))
            .ToList();
        Assert.Single(completeEvents);
        Assert.Contains("\"tagKind\":\"preset\"", completeEvents[0].PayloadJson!);
        Assert.Contains("\"tagValue\":\"sprzet\"", completeEvents[0].PayloadJson!);
        Assert.Contains("\"additionalTags\":[", completeEvents[0].PayloadJson!);
        Assert.Contains("sala", completeEvents[0].PayloadJson!);
        Assert.Contains("Rampa", completeEvents[0].PayloadJson!);

        var shotEvents = history
            .Where(x => x.EventType == "ForemanDuringShotUpserted" && x.PayloadJson is not null && x.PayloadJson.Contains(mediaId!, StringComparison.Ordinal))
            .ToList();
        Assert.Single(shotEvents);
    }

    [Fact]
    public async Task Subcontractor_can_update_tags_for_completed_media_and_read_model_uses_latest_values()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Media 12",
            sapNumber = "SAP-FOREMAN-MEDIA-1",
            executionDate = "2026-03-23",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 557",
            email = $"foreman_retag_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var uploaded = await UploadCompletedForemanMedia(
            subcontractorClient,
            created.OrderId,
            context: "before",
            clientMediaId: "photo-retag-1",
            tagKind: "preset",
            tagValue: "wejscie",
            additionalTags:
            [
                new ForemanPhotoTagPayload("preset", "sala"),
            ]);

        var retagMutationId = "mut-media-retag-1";
        var retagResponse = await subcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-media/{uploaded.MediaId}/tags",
            new
            {
                mutationId = retagMutationId,
                tagKind = "preset",
                tagValue = "sprzet",
                additionalTags = new[]
                {
                    new { kind = "custom", value = "Rampa" },
                },
            });
        Assert.Equal(HttpStatusCode.OK, retagResponse.StatusCode);

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.NotNull(workflow.MediaSummary);
        Assert.NotNull(workflow.BeforePhotos);

        var latestMedia = Assert.Single(workflow.MediaSummary.Latest!, item => item.MediaId == uploaded.MediaId);
        Assert.Equal("sprzet", latestMedia.TagValue);
        var latestTag = Assert.Single(latestMedia.AdditionalTags!);
        Assert.Equal("custom", latestTag.Kind);
        Assert.Equal("Rampa", latestTag.Value);

        var beforePhoto = Assert.Single(workflow.BeforePhotos!, item => item.MediaId == uploaded.MediaId);
        Assert.Equal("sprzet", beforePhoto.TagValue);
        var beforeTag = Assert.Single(beforePhoto.AdditionalTags!);
        Assert.Equal("custom", beforeTag.Kind);
        Assert.Equal("Rampa", beforeTag.Value);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId)
            .ToListAsync();

        var retagEvents = history
            .Where(x => x.EventType == "ForemanMediaTagsUpdated" && x.PayloadJson is not null && x.PayloadJson.Contains(retagMutationId, StringComparison.Ordinal))
            .ToList();
        Assert.Single(retagEvents);
        Assert.Contains("\"tagValue\":\"sprzet\"", retagEvents[0].PayloadJson!);
        Assert.Contains("Rampa", retagEvents[0].PayloadJson!);
    }

    [Fact]
    public async Task Foreman_workflow_projects_client_warehouse_objects_into_during_objects_with_shared_ordering_and_metadata()
    {
        using var context = await PrepareClientWarehouseDuringContext();

        var replaceWarehouseObjects = await context.CoordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/warehouse-delivery-objects",
            new object[]
            {
                new { name = "Regal bialy" },
                new { name = "Lada" },
            });
        Assert.Equal(HttpStatusCode.OK, replaceWarehouseObjects.StatusCode);
        var details = await replaceWarehouseObjects.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(details);
        var warehouseObjects = details.StageData?.DataCollection?.WarehouseDeliveryObjects;
        Assert.NotNull(warehouseObjects);
        Assert.Equal(2, warehouseObjects.Count);

        var mobileObjectResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = "during-local-1",
                name = "Szafa chlodnicza",
                mutationId = "mut-during-local-1",
            });
        Assert.Equal(HttpStatusCode.OK, mobileObjectResponse.StatusCode);

        var firstWarehouseId = warehouseObjects[0].ObjectId;
        var secondWarehouseId = warehouseObjects[1].ObjectId;

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var persistedWarehouseObjects = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
                .Where(x => x.OrderId == context.OrderId)
                .OrderBy(x => x.Sequence)
                .ToListAsync();

            persistedWarehouseObjects[0].CreatedAt = DateTimeOffset.Parse("2026-03-24T08:00:00+00:00");
            persistedWarehouseObjects[1].CreatedAt = DateTimeOffset.Parse("2026-03-24T10:00:00+00:00");

            var foremanUpsert = (await db.Set<OrderV2HistoryEntryEntity>()
                    .Where(x => x.OrderId == context.OrderId && x.EventType == "ForemanDuringObjectUpserted" && x.PayloadJson != null)
                    .ToListAsync())
                .Single(x => x.PayloadJson!.Contains("\"objectId\":\"during-local-1\"", StringComparison.Ordinal));
            foremanUpsert.OccurredAt = DateTimeOffset.Parse("2026-03-24T09:00:00+00:00");

            await db.SaveChangesAsync();
        }

        var workflow = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.NotNull(workflow.DuringObjects);

        Assert.Collection(
            workflow.DuringObjects!,
            first =>
            {
                Assert.Equal(firstWarehouseId.ToString(), first.ObjectId);
                Assert.Equal("Regal bialy", first.Name);
                Assert.True(first.IsClientWarehouse);
                Assert.Equal("Magazyn klienta", first.Tag);
                Assert.Equal("Do wysyłki (magazyn klienta)", first.StatusLabel);
                Assert.NotNull(first.WarehouseReceiptSeries);
                Assert.NotNull(first.WarehouseReceiptSlots);
                Assert.Equal("missing", first.Shots.Front.Status);
                Assert.Equal("missing", first.Shots.Left.Status);
                Assert.Equal("missing", first.Shots.Right.Status);
                Assert.Equal("missing", first.Shots.Back.Status);
            },
            second =>
            {
                Assert.Equal("during-local-1", second.ObjectId);
                Assert.Equal("Szafa chlodnicza", second.Name);
                Assert.False(second.IsClientWarehouse);
                Assert.Null(second.Tag);
                Assert.Null(second.StatusLabel);
                Assert.Null(second.WarehouseReceiptSeries);
                Assert.Null(second.WarehouseReceiptSlots);
                Assert.Equal("missing", second.Shots.Front.Status);
                Assert.Equal("missing", second.Shots.Left.Status);
                Assert.Equal("missing", second.Shots.Right.Status);
                Assert.Equal("missing", second.Shots.Back.Status);
            },
            third =>
            {
                Assert.Equal(secondWarehouseId.ToString(), third.ObjectId);
                Assert.Equal("Lada", third.Name);
                Assert.True(third.IsClientWarehouse);
                Assert.Equal("Magazyn klienta", third.Tag);
                Assert.Equal("Do wysyłki (magazyn klienta)", third.StatusLabel);
                Assert.NotNull(third.WarehouseReceiptSeries);
                Assert.NotNull(third.WarehouseReceiptSlots);
                Assert.Equal("missing", third.Shots.Front.Status);
                Assert.Equal("missing", third.Shots.Left.Status);
                Assert.Equal("missing", third.Shots.Right.Status);
                Assert.Equal("missing", third.Shots.Back.Status);
            });
    }

    [Fact]
    public async Task Foreman_workflow_hides_and_restores_warehouse_receipt_shape_when_client_warehouse_flag_changes_for_guid_object()
    {
        using var context = await PrepareClientWarehouseDuringContext();

        var replaceWarehouseObjects = await context.CoordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/warehouse-delivery-objects",
            new object[] { new { name = "Regal bialy" } });
        Assert.Equal(HttpStatusCode.OK, replaceWarehouseObjects.StatusCode);
        var details = await replaceWarehouseObjects.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(details);
        var warehouseObjectId = Assert.Single(details.StageData?.DataCollection?.WarehouseDeliveryObjects ?? []).ObjectId;

        async Task<OrderV2ForemanWorkflowDuringObjectResponse> ReadDuringObject()
        {
            var workflow = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
                $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
            Assert.NotNull(workflow);
            return Assert.Single(workflow.DuringObjects!, item => item.ObjectId == warehouseObjectId.ToString());
        }

        var initialObject = await ReadDuringObject();
        Assert.True(initialObject.IsClientWarehouse);
        Assert.NotNull(initialObject.WarehouseReceiptSeries);
        Assert.NotNull(initialObject.WarehouseReceiptSlots);

        var markAsRegularResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = warehouseObjectId,
                name = "Regal bialy",
                isClientWarehouse = false,
                mutationId = "mut-guid-warehouse-off",
            });
        Assert.Equal(HttpStatusCode.OK, markAsRegularResponse.StatusCode);

        var regularObject = await ReadDuringObject();
        Assert.False(regularObject.IsClientWarehouse);
        Assert.Null(regularObject.Tag);
        Assert.Null(regularObject.StatusLabel);
        Assert.Null(regularObject.WarehouseReceiptSeries);
        Assert.Null(regularObject.WarehouseReceiptSlots);

        var markAsWarehouseResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId = warehouseObjectId,
                name = "Regal bialy",
                isClientWarehouse = true,
                mutationId = "mut-guid-warehouse-on",
            });
        Assert.Equal(HttpStatusCode.OK, markAsWarehouseResponse.StatusCode);

        var restoredWarehouseObject = await ReadDuringObject();
        Assert.True(restoredWarehouseObject.IsClientWarehouse);
        Assert.Equal("Magazyn klienta", restoredWarehouseObject.Tag);
        Assert.Equal("Do wysyłki (magazyn klienta)", restoredWarehouseObject.StatusLabel);
        Assert.NotNull(restoredWarehouseObject.WarehouseReceiptSeries);
        Assert.NotNull(restoredWarehouseObject.WarehouseReceiptSlots);
    }

    [Fact]
    public async Task Foreman_workflow_promotes_regular_during_object_to_client_warehouse_without_changing_visible_object_identity_or_demolition_shots()
    {
        using var context = await PrepareClientWarehouseDuringContext();

        const string objectId = "during-local-regular-1";

        var createRegularObjectResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name = "Szafa chłodnicza",
                mutationId = "mut-regular-object-create",
            });
        Assert.Equal(HttpStatusCode.OK, createRegularObjectResponse.StatusCode);

        var frontPhoto = await UploadCompletedForemanMedia(
            context.SubcontractorClient,
            context.OrderId,
            "during",
            $"during-front-regular-{Guid.NewGuid():N}",
            objectId,
            "front");

        var upsertFrontShotResponse = await context.SubcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects/{objectId}/shots/front",
            new
            {
                clientPhotoId = frontPhoto.ClientMediaId,
                mediaId = frontPhoto.MediaId,
                mutationId = "mut-regular-object-front",
            });
        Assert.Equal(HttpStatusCode.OK, upsertFrontShotResponse.StatusCode);

        var promoteToWarehouseResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name = "Szafa chłodnicza",
                isClientWarehouse = true,
                mutationId = "mut-regular-object-warehouse-on",
            });
        Assert.Equal(HttpStatusCode.OK, promoteToWarehouseResponse.StatusCode);

        async Task<OrderV2ForemanWorkflowDuringObjectResponse> ReadDuringObject()
        {
            var workflow = await context.SubcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
                $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow");
            Assert.NotNull(workflow);
            return Assert.Single(workflow.DuringObjects!, item => item.ObjectId == objectId);
        }

        var promotedObject = await ReadDuringObject();
        Assert.Equal(objectId, promotedObject.ObjectId);
        Assert.Equal("Szafa chłodnicza", promotedObject.Name);
        Assert.True(promotedObject.IsClientWarehouse);
        Assert.Equal("Magazyn klienta", promotedObject.Tag);
        Assert.Equal("Do wysyłki (magazyn klienta)", promotedObject.StatusLabel);
        Assert.Equal("done", promotedObject.Shots.Front.Status);
        Assert.Equal(frontPhoto.MediaId, promotedObject.Shots.Front.MediaId);
        Assert.NotNull(promotedObject.WarehouseReceiptSeries);
        Assert.NotNull(promotedObject.WarehouseReceiptSlots);

        Guid warehouseObjectId;
        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var persistedWarehouseObject = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
                .AsNoTracking()
                .SingleAsync(x => x.OrderId == context.OrderId);

            warehouseObjectId = persistedWarehouseObject.Id;
            Assert.Equal("Szafa chłodnicza", persistedWarehouseObject.Name);

            var history = await db.Set<OrderV2HistoryEntryEntity>()
                .AsNoTracking()
                .Where(x => x.OrderId == context.OrderId && x.EventType == "ForemanDuringObjectUpserted")
                .OrderBy(x => x.OccurredAt)
                .ThenBy(x => x.Id)
                .ToListAsync();

            Assert.Contains(
                history,
                entry => entry.PayloadJson is not null
                         && entry.PayloadJson.Contains($"\"objectId\":\"{objectId}\"", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains("\"isClientWarehouse\":true", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains($"\"warehouseObjectId\":\"{warehouseObjectId}\"", StringComparison.Ordinal));
        }

        var demoteToRegularResponse = await context.SubcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{context.OrderId}/foreman-workflow/during/objects",
            new
            {
                objectId,
                name = "Szafa chłodnicza",
                isClientWarehouse = false,
                mutationId = "mut-regular-object-warehouse-off",
            });
        Assert.Equal(HttpStatusCode.OK, demoteToRegularResponse.StatusCode);

        var regularObject = await ReadDuringObject();
        Assert.Equal(objectId, regularObject.ObjectId);
        Assert.False(regularObject.IsClientWarehouse);
        Assert.Null(regularObject.Tag);
        Assert.Null(regularObject.StatusLabel);
        Assert.Equal("done", regularObject.Shots.Front.Status);
        Assert.Equal(frontPhoto.MediaId, regularObject.Shots.Front.MediaId);
        Assert.Null(regularObject.WarehouseReceiptSeries);
        Assert.Null(regularObject.WarehouseReceiptSlots);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var persistedWarehouseObjects = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
                .AsNoTracking()
                .Where(x => x.OrderId == context.OrderId)
                .ToListAsync();
            Assert.Empty(persistedWarehouseObjects);

            var history = await db.Set<OrderV2HistoryEntryEntity>()
                .AsNoTracking()
                .Where(x => x.OrderId == context.OrderId && x.EventType == "ForemanDuringObjectUpserted")
                .OrderBy(x => x.OccurredAt)
                .ThenBy(x => x.Id)
                .ToListAsync();

            Assert.Contains(
                history,
                entry => entry.PayloadJson is not null
                         && entry.PayloadJson.Contains($"\"objectId\":\"{objectId}\"", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains("\"isClientWarehouse\":false", StringComparison.Ordinal)
                         && entry.PayloadJson.Contains($"\"warehouseObjectId\":\"{warehouseObjectId}\"", StringComparison.Ordinal));
        }
    }

    [Fact]
    public async Task Subcontractor_can_report_scope_issue_and_coordinator_can_decide_it()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Wroclaw, ul. Scope 9",
            sapNumber = "SAP-FOREMAN-SCOPE-1",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 555",
            email = $"foreman_scope_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        await CompleteForemanBeforeStep(
            subcontractorClient,
            coordinatorClient,
            created.OrderId,
            "mut-before-submit-scope-issue");

        var scopeMutationId = "mut-scope-1";
        var reportScope = await subcontractorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/issues/scope",
            new
            {
                scopeType = "expand",
                photosCount = 2,
                note = "Potrzebne dodatkowe elementy demontazu",
                mutationId = scopeMutationId,
            });
        Assert.Equal(HttpStatusCode.OK, reportScope.StatusCode);

        var reportPayload = await reportScope.Content.ReadFromJsonAsync<ForemanScopeIssueCreateResponse>();
        Assert.NotNull(reportPayload);
        Assert.False(string.IsNullOrWhiteSpace(reportPayload.RequestId));

        var detailsAfterScopeIssue = await subcontractorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterScopeIssue);
        Assert.Equal("WRealizacji", detailsAfterScopeIssue.BusinessStatus);
        Assert.Equal("OCZEKUJE_DECYZJI_KOORDYNATORA", detailsAfterScopeIssue.ForemanWorkflowStatus);

        var listAfterScopeIssue = await subcontractorClient.GetFromJsonAsync<List<OrderV2ListItemResponse>>("/api/orders-v2/orders");
        Assert.NotNull(listAfterScopeIssue);
        var rowAfterScopeIssue = Assert.Single(listAfterScopeIssue, x => x.OrderId == created.OrderId);
        Assert.Equal("OCZEKUJE_DECYZJI_KOORDYNATORA", rowAfterScopeIssue.ForemanWorkflowStatus);

        var workflowAfterScopeIssue = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfterScopeIssue);
        Assert.Equal("OCZEKUJE_DECYZJI_KOORDYNATORA", workflowAfterScopeIssue.ForemanWorkflowStatus);
        Assert.Equal("blocked", workflowAfterScopeIssue.StepStatuses.During);
        Assert.Equal("CheckStatus", workflowAfterScopeIssue.NextAction);

        var statusAfterScopeIssue = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowStatusResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/status");
        Assert.NotNull(statusAfterScopeIssue);
        Assert.Equal("OCZEKUJE_DECYZJI_KOORDYNATORA", statusAfterScopeIssue.ForemanWorkflowStatus);
        Assert.Equal("CheckStatus", statusAfterScopeIssue.NextAction);
        Assert.Equal("coordinator", statusAfterScopeIssue.WaitingOwner);
        Assert.False(string.IsNullOrWhiteSpace(statusAfterScopeIssue.WaitingReason));
        Assert.True(statusAfterScopeIssue.WaitingSlaMinutes > 0);

        var decisionMutationId = "mut-scope-decision-1";
        var decideScope = await coordinatorClient.PostAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/issues/scope/{reportPayload.RequestId}/decision",
            new
            {
                decision = "Approved",
                note = "Zakres rozszerzony zaakceptowany",
                mutationId = decisionMutationId,
            });
        Assert.Equal(HttpStatusCode.OK, decideScope.StatusCode);

        var detailsAfterDecision = await subcontractorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created.OrderId}");
        Assert.NotNull(detailsAfterDecision);
        Assert.Equal("WRealizacji", detailsAfterDecision.BusinessStatus);
        Assert.Equal("W_REALIZACJI", detailsAfterDecision.ForemanWorkflowStatus);

        var workflowAfterDecision = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflowAfterDecision);
        Assert.Equal("W_REALIZACJI", workflowAfterDecision.ForemanWorkflowStatus);
        Assert.Equal("in_progress", workflowAfterDecision.StepStatuses.During);
        Assert.Equal("ContinueDuring", workflowAfterDecision.NextAction);

        var statusAfterDecision = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowStatusResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow/status");
        Assert.NotNull(statusAfterDecision);
        Assert.Equal("W_REALIZACJI", statusAfterDecision.ForemanWorkflowStatus);
        Assert.Equal("ContinueDuring", statusAfterDecision.NextAction);
        Assert.Null(statusAfterDecision.WaitingOwner);
        Assert.Null(statusAfterDecision.WaitingReason);
        Assert.Null(statusAfterDecision.WaitingSlaMinutes);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId)
            .ToListAsync();

        var scopeEvents = history
            .Where(x => x.EventType == "ForemanIssueScopeReported" && x.PayloadJson is not null && x.PayloadJson.Contains(scopeMutationId, StringComparison.Ordinal))
            .ToList();
        Assert.Single(scopeEvents);

        var decisionEvents = history
            .Where(x => x.EventType == "ForemanIssueScopeDecided" && x.PayloadJson is not null && x.PayloadJson.Contains(decisionMutationId, StringComparison.Ordinal))
            .ToList();
        Assert.Single(decisionEvents);
    }


    [Fact]
    public async Task Subcontractor_mobile_sync_batch_is_idempotent_per_mutation_id()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Sync 7",
            sapNumber = "SAP-FOREMAN-SYNC-1",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 557",
            email = $"foreman_sync_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        await CompleteForemanBeforeStep(
            subcontractorClient,
            coordinatorClient,
            created.OrderId,
            "mut-before-submit-sync-idempotent");

        var mutationId = "mut-sync-batch-1";
        var firstSyncResponse = await subcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = created.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:00:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "queue-local-1",
                            context = "during",
                            duringObjectId = "obj-1",
                            duringShotKey = "front",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });
        Assert.Equal(HttpStatusCode.OK, firstSyncResponse.StatusCode);
        var firstSync = await firstSyncResponse.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(firstSync);
        var firstResult = Assert.Single(firstSync.Results);
        Assert.Equal(mutationId, firstResult.MutationId);
        Assert.Equal("applied", firstResult.Status);
        Assert.NotNull(firstResult.ServerVersion);
        Assert.Null(firstResult.ErrorCode);

        var secondSyncResponse = await subcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = created.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:00:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "queue-local-1",
                            context = "during",
                            duringObjectId = "obj-1",
                            duringShotKey = "front",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });
        Assert.Equal(HttpStatusCode.OK, secondSyncResponse.StatusCode);
        var secondSync = await secondSyncResponse.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(secondSync);
        var secondResult = Assert.Single(secondSync.Results);
        Assert.Equal(mutationId, secondResult.MutationId);
        Assert.Equal("duplicate", secondResult.Status);
        Assert.NotNull(secondResult.ServerVersion);
        Assert.Null(secondResult.ErrorCode);
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_returns_conflict_with_server_patch_when_base_version_is_stale()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Sync 8",
            sapNumber = "SAP-FOREMAN-SYNC-2",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 558",
            email = $"foreman_sync_worker_conflict_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        await CompleteForemanBeforeStep(
            subcontractorClient,
            coordinatorClient,
            created.OrderId,
            "mut-before-submit-sync-conflict");

        var firstMutationId = "mut-sync-conflict-1";
        var firstSyncResponse = await subcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId = firstMutationId,
                        orderId = created.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:00:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "queue-local-1",
                            context = "during",
                            duringObjectId = "obj-1",
                            duringShotKey = "front",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });
        Assert.Equal(HttpStatusCode.OK, firstSyncResponse.StatusCode);
        var firstSync = await firstSyncResponse.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(firstSync);
        var firstResult = Assert.Single(firstSync.Results);
        Assert.Equal("applied", firstResult.Status);
        Assert.NotNull(firstResult.ServerVersion);

        var staleBaseVersion = Math.Max(0, firstResult.ServerVersion!.Value - 1);
        var secondMutationId = "mut-sync-conflict-2";
        var secondSyncResponse = await subcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId = secondMutationId,
                        orderId = created.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:02:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "queue-local-2",
                            context = "during",
                            duringObjectId = "obj-2",
                            duringShotKey = "left",
                        },
                        baseVersion = staleBaseVersion,
                    },
                },
            });
        Assert.Equal(HttpStatusCode.OK, secondSyncResponse.StatusCode);
        var secondSync = await secondSyncResponse.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(secondSync);
        var secondResult = Assert.Single(secondSync.Results);
        Assert.Equal(secondMutationId, secondResult.MutationId);
        Assert.Equal("conflict", secondResult.Status);
        Assert.Equal(firstResult.ServerVersion, secondResult.ServerVersion);
        Assert.Equal("FOREMAN_SYNC_BASE_VERSION_CONFLICT", secondResult.ErrorCode);
        Assert.NotNull(secondResult.ServerStatePatch);
        Assert.Equal(created.OrderId.ToString(), secondResult.ServerStatePatch!["orderId"]?.GetValue<string>());
        Assert.Equal(firstResult.ServerVersion, secondResult.ServerStatePatch!["latestServerVersion"]?.GetValue<long>());

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId && x.EventType == "ForemanMobileSyncMutationApplied")
            .ToListAsync();

        var appliedFirstMutation = history.Count(x => x.PayloadJson is not null && x.PayloadJson.Contains(firstMutationId, StringComparison.Ordinal));
        var appliedSecondMutation = history.Count(x => x.PayloadJson is not null && x.PayloadJson.Contains(secondMutationId, StringComparison.Ordinal));
        Assert.Equal(1, appliedFirstMutation);
        Assert.Equal(0, appliedSecondMutation);
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_accepts_extra_during_photo_payload()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Sync 7",
            sapNumber = "SAP-FOREMAN-SYNC-1",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 557",
            email = $"foreman_sync_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        await CompleteForemanBeforeStep(
            subcontractorClient,
            coordinatorClient,
            created.OrderId,
            "mut-before-submit-sync-extra-during");

        var mutationId = "mut-sync-extra-during-1";
        var syncResponse = await subcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = created.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:06:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "queue-extra-1",
                            context = "during",
                            duringObjectId = "obj-extra-1",
                            duringPhotoKind = "extra",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });
        Assert.Equal(HttpStatusCode.OK, syncResponse.StatusCode);

        var sync = await syncResponse.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(sync);
        var result = Assert.Single(sync.Results);
        Assert.Equal(mutationId, result.MutationId);
        Assert.Equal("applied", result.Status);
        Assert.NotNull(result.ServerVersion);
        Assert.Null(result.ErrorCode);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId && x.EventType == "ForemanMobileSyncMutationApplied")
            .ToListAsync();

        Assert.Contains(history, x => x.PayloadJson is not null && x.PayloadJson.Contains(mutationId, StringComparison.Ordinal));
        Assert.Contains(history, x => x.PayloadJson is not null && x.PayloadJson.Contains("\"duringPhotoKind\":\"extra\"", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Subcontractor_mobile_sync_batch_rejects_photo_payload_without_required_operational_fields()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Poznan, ul. Sync 9",
            sapNumber = "SAP-FOREMAN-SYNC-3",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var updateTechnical = await specialistClient.PutAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji", new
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
        Assert.Equal(HttpStatusCode.OK, updateTechnical.StatusCode);

        var markReady = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/CompleteTechnicalDataBefore72h", content: null);
        Assert.Equal(HttpStatusCode.OK, markReady.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 331 559",
            email = $"foreman_sync_worker_invalid_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var updateCoordinatorDataCollection = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/ZbieranieInformacji",
            new
            {
                estimatedAmount = "2450",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
                subcontractorId = string.Empty,
            });
        Assert.Equal(HttpStatusCode.OK, updateCoordinatorDataCollection.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);
        await CompleteDelegatedSubcontractorCrew(created.OrderId, seeded, subcontractorClient);

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        await CompleteForemanBeforeStep(
            subcontractorClient,
            coordinatorClient,
            created.OrderId,
            "mut-before-submit-sync-invalid-payload");

        var mutationId = "mut-sync-invalid-payload-1";
        var syncResponse = await subcontractorClient.PostAsJsonAsync(
            "/api/orders-v2/mobile-sync/batch",
            new
            {
                mutations = new[]
                {
                    new
                    {
                        mutationId,
                        orderId = created.OrderId,
                        type = "photo",
                        deviceId = "device-001",
                        createdAt = "2026-03-24T10:04:00.000Z",
                        payload = new
                        {
                            operation = "photo_capture",
                            syncRefId = "queue-invalid-1",
                            context = "during",
                        },
                        baseVersion = (long?)null,
                    },
                },
            });
        Assert.Equal(HttpStatusCode.OK, syncResponse.StatusCode);

        var sync = await syncResponse.Content.ReadFromJsonAsync<OrdersV2MobileSyncBatchResponse>();
        Assert.NotNull(sync);
        var result = Assert.Single(sync.Results);
        Assert.Equal(mutationId, result.MutationId);
        Assert.Equal("rejected", result.Status);
        Assert.Equal("FOREMAN_SYNC_INVALID_PAYLOAD", result.ErrorCode);
        Assert.Null(result.ServerVersion);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var history = await db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == created.OrderId && x.EventType == "ForemanMobileSyncMutationApplied")
            .ToListAsync();

        Assert.DoesNotContain(history, x => x.PayloadJson is not null && x.PayloadJson.Contains(mutationId, StringComparison.Ordinal));
    }


    [Fact]
    public async Task Foreman_workflow_prefers_createdAt_from_media_payload_as_photo_timestamp()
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

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Timestamp 1",
            sapNumber = "SAP-FOREMAN-TIME-1",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submitMinimum = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submitMinimum.StatusCode);

        var workerResponse = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Timer",
            phone = "+48 700 111 444",
            email = $"foreman_time_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, workerResponse.StatusCode);
        var worker = await workerResponse.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        await CompleteDelegatedOrderReadyToStartExecution(
            seeded,
            created.OrderId,
            specialistClient,
            coordinatorClient,
            subcontractorClient,
            worker.WorkerId,
            estimatedAmount: "2450");

        var startExecution = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/StartExecution",
            content: null);
        Assert.Equal(HttpStatusCode.OK, startExecution.StatusCode);

        var uploaded = await UploadCompletedForemanMedia(
            subcontractorClient,
            created.OrderId,
            context: "before",
            clientMediaId: "before-time-1",
            tagKind: "preset",
            tagValue: "wejscie");

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var completedEntry = await db.Set<OrderV2HistoryEntryEntity>()
                .SingleAsync(x => x.OrderId == created.OrderId && x.EventType == "ForemanMediaCompleted" && x.PayloadJson != null && x.PayloadJson.Contains(uploaded.MediaId));

            var payload = JsonNode.Parse(completedEntry.PayloadJson!)!.AsObject();
            payload["createdAt"] = "2026-03-24T10:01:00.000Z";
            completedEntry.PayloadJson = payload.ToJsonString();

            await db.SaveChangesAsync();
        }

        var workflow = await subcontractorClient.GetFromJsonAsync<OrderV2ForemanWorkflowResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        Assert.NotNull(workflow.BeforePhotos);
        Assert.NotNull(workflow.MediaSummary);

        var beforePhoto = Assert.Single(workflow.BeforePhotos, item => item.MediaId == uploaded.MediaId);
        Assert.Equal("2026-03-24T10:01:00.0000000+00:00", beforePhoto.CompletedAt);

        var latestMedia = Assert.Single(workflow.MediaSummary.Latest!, item => item.MediaId == uploaded.MediaId);
        Assert.Equal("2026-03-24T10:01:00.0000000+00:00", latestMedia.CompletedAt);
    }


    [Fact]
    public async Task Coordinator_cannot_edit_crew_fields_in_settlement_stage_after_subcontractor_delegation()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Katowice, ul. Delegacyjna 11",
            sapNumber = "SAP-SETTLEMENT-1",
            executionDate = "2026-03-20",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var submit = await specialistClient.PostAsync($"/api/orders-v2/orders/{created.OrderId}/transitions/SubmitMinimumData", content: null);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);

        var assign = await coordinatorClient.PostAsJsonAsync($"/api/orders-v2/orders/{created.OrderId}/subcontractor-assignment", new
        {
            subcontractorId = seeded.SubcontractorId,
        });
        Assert.Equal(HttpStatusCode.OK, assign.StatusCode);

        var createWorker = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Jan",
            lastName = "Monter",
            phone = "+48 700 111 222",
            email = $"settlement_locked_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorker.StatusCode);
        var worker = await createWorker.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(worker);

        var settlementUpdate = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/orders/{created.OrderId}/stages/WRealizacji",
            new
            {
                demolitionAmount = "1200",
                workDocumentationPdf = "https://example.test/work-documentation.pdf",
                invoiceIssued = "Tak",
                foremanWorkerId = worker.WorkerId,
                workerIds = new[] { worker.WorkerId },
            });

        Assert.Equal(HttpStatusCode.Conflict, settlementUpdate.StatusCode);
        var payload = await settlementUpdate.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("VALIDATION_SETTLEMENT_CREW_LOCKED", payload.Code);
    }


}


