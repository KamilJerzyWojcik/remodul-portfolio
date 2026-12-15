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
    public async Task Outsider_coordinator_cannot_read_orders_v2_timeline_for_foreign_tenant()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var outsiderCoordinatorToken = await Login(seeded.OutsiderCoordinatorLogin, "HASLO8");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var outsiderCoordinatorClient = CreateAuthedClient(outsiderCoordinatorToken);

        var createResponse = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Lublin, ul. Scope 9",
            sapNumber = "SAP-HISTORY-DENIED",
            executionDate = "2026-03-19",
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var deniedTimeline = await outsiderCoordinatorClient.GetAsync($"/api/orders-v2/orders/{created.OrderId}/history");
        Assert.Equal(HttpStatusCode.Forbidden, deniedTimeline.StatusCode);
        var payload = await deniedTimeline.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", payload.Code);
    }


    [Fact]
    public async Task Coordinator_can_manage_subcontractor_and_worker_modules_with_password_reset()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var subcontractorEmail = $"podw_{Guid.NewGuid():N}@example.com";
        var createSubcontractor = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/subcontractors", new
        {
            firstName = "Nowy",
            lastName = "Podwykonawca",
            phone = "+48 600 111 333",
            email = subcontractorEmail,
        });

        Assert.Equal(HttpStatusCode.Created, createSubcontractor.StatusCode);
        var createdSubcontractor = await createSubcontractor.Content.ReadFromJsonAsync<OrderV2SubcontractorCreateResponse>();
        Assert.NotNull(createdSubcontractor);
        Assert.Equal("Nowy", createdSubcontractor.FirstName);
        Assert.Equal(subcontractorEmail, createdSubcontractor.Email);
        Assert.False(string.IsNullOrWhiteSpace(createdSubcontractor.GeneratedPassword));

        var subcontractorLoginResponse = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = subcontractorEmail,
            password = createdSubcontractor.GeneratedPassword,
        });
        Assert.Equal(HttpStatusCode.OK, subcontractorLoginResponse.StatusCode);
        var subcontractorLoginPayload = await subcontractorLoginResponse.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(subcontractorLoginPayload);
        Assert.Equal("Podwykonawca", subcontractorLoginPayload.OrdersRole);
        Assert.Equal(seeded.ContractorTenantId, subcontractorLoginPayload.TenantAccountId);

        var updatedSubcontractorEmail = $"podw_updated_{Guid.NewGuid():N}@example.com";
        var updateSubcontractor = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/subcontractors/{createdSubcontractor.SubcontractorId}",
            new
            {
                firstName = "Nowy",
                lastName = "Podwykonawca-Edit",
                phone = "+48 600 222 333",
                email = updatedSubcontractorEmail,
            });
        Assert.Equal(HttpStatusCode.OK, updateSubcontractor.StatusCode);

        var oldLoginAfterUpdate = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = subcontractorEmail,
            password = createdSubcontractor.GeneratedPassword,
        });
        Assert.Equal(HttpStatusCode.Unauthorized, oldLoginAfterUpdate.StatusCode);

        var loginAfterEmailUpdate = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = updatedSubcontractorEmail,
            password = createdSubcontractor.GeneratedPassword,
        });
        Assert.Equal(HttpStatusCode.OK, loginAfterEmailUpdate.StatusCode);

        var resetSubcontractorPassword = await coordinatorClient.PostAsync(
            $"/api/orders-v2/subcontractors/{createdSubcontractor.SubcontractorId}/reset-password",
            content: null);
        Assert.Equal(HttpStatusCode.OK, resetSubcontractorPassword.StatusCode);
        var resetPayload = await resetSubcontractorPassword.Content.ReadFromJsonAsync<GeneratedPasswordResponse>();
        Assert.NotNull(resetPayload);
        Assert.False(string.IsNullOrWhiteSpace(resetPayload.GeneratedPassword));

        var oldPasswordAfterReset = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = updatedSubcontractorEmail,
            password = createdSubcontractor.GeneratedPassword,
        });
        Assert.Equal(HttpStatusCode.Unauthorized, oldPasswordAfterReset.StatusCode);

        var loginAfterReset = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = updatedSubcontractorEmail,
            password = resetPayload.GeneratedPassword,
        });
        Assert.Equal(HttpStatusCode.OK, loginAfterReset.StatusCode);

        var createWorker = await coordinatorClient.PostAsJsonAsync("/api/orders-v2/workers", new
        {
            firstName = "Ala",
            lastName = "Monter",
            phone = "+48 700 111 222",
            email = $"worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWorker.StatusCode);
        var createdWorker = await createWorker.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(createdWorker);
        Assert.Equal("Ala", createdWorker.FirstName);
        Assert.False(string.IsNullOrWhiteSpace(createdWorker.GeneratedPassword));

        using (var workerPwaSession = await _fixture.Factory.LoginAsCookieSession(
                   createdWorker.Email,
                   createdWorker.GeneratedPassword,
                   browserSurface: "pwa"))
        {
            Assert.Equal("Contractor", workerPwaSession.Role);
            Assert.Equal("OrdersActor", workerPwaSession.AccountKind);
            Assert.Equal("Pracownik", workerPwaSession.OrdersRole);
            Assert.Equal(seeded.ContractorTenantId, workerPwaSession.TenantAccountId);

            var workerMe = await workerPwaSession.Client.GetFromJsonAsync<LoginResponse>("/api/auth/me");
            Assert.NotNull(workerMe);
            Assert.Equal(workerPwaSession.AccountId, workerMe.AccountId);
            Assert.Equal("Pracownik", workerMe.OrdersRole);
            Assert.Equal(seeded.ContractorTenantId, workerMe.TenantAccountId);
        }

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var workerEntity = await db.Set<OrderV2WorkerEntity>()
                .AsNoTracking()
                .SingleOrDefaultAsync(x => x.Id == createdWorker.WorkerId);

            Assert.NotNull(workerEntity);
            Assert.Null(workerEntity.SubcontractorId);
            Assert.False(string.IsNullOrWhiteSpace(workerEntity.PasswordHash));
            Assert.True(passwordHasher.VerifyHashedPassword(workerEntity.PasswordHash!, createdWorker.GeneratedPassword));

            var account = await db.Set<AccountEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Login == createdWorker.Email);
            Assert.NotNull(account);
            Assert.Equal(AccountRole.Contractor, account.Role);
            Assert.Equal(AccountKind.OrdersActor, account.AccountKind);
            Assert.Equal(AccountStatus.Active, account.Status);
            Assert.True(passwordHasher.VerifyHashedPassword(account.PasswordHash, createdWorker.GeneratedPassword));

            var profile = await db.Set<OrderV2ActorProfileEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.AccountId == account.Id);
            Assert.NotNull(profile);
            Assert.Equal("Pracownik", profile.OrdersRole);
            Assert.Equal(seeded.ContractorTenantId, profile.TenantAccountId);
            Assert.True(profile.IsActive);
        }

        var resetWorkerPassword = await coordinatorClient.PostAsync(
            $"/api/orders-v2/workers/{createdWorker.WorkerId}/reset-password",
            content: null);
        Assert.Equal(HttpStatusCode.OK, resetWorkerPassword.StatusCode);
        var resetWorkerPayload = await resetWorkerPassword.Content.ReadFromJsonAsync<GeneratedPasswordResponse>();
        Assert.NotNull(resetWorkerPayload);
        Assert.False(string.IsNullOrWhiteSpace(resetWorkerPayload.GeneratedPassword));

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var workerEntity = await db.Set<OrderV2WorkerEntity>()
                .AsNoTracking()
                .SingleOrDefaultAsync(x => x.Id == createdWorker.WorkerId);

            Assert.NotNull(workerEntity);
            Assert.False(string.IsNullOrWhiteSpace(workerEntity.PasswordHash));
            Assert.False(passwordHasher.VerifyHashedPassword(workerEntity.PasswordHash!, createdWorker.GeneratedPassword));
            Assert.True(passwordHasher.VerifyHashedPassword(workerEntity.PasswordHash!, resetWorkerPayload.GeneratedPassword));

            var account = await db.Set<AccountEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Login == createdWorker.Email);
            Assert.NotNull(account);
            Assert.False(passwordHasher.VerifyHashedPassword(account.PasswordHash, createdWorker.GeneratedPassword));
            Assert.True(passwordHasher.VerifyHashedPassword(account.PasswordHash, resetWorkerPayload.GeneratedPassword));
        }

        using (var pwaOldPasswordClient = _fixture.Factory.CreateCookieSessionClient("pwa"))
        {
            var oldWorkerPasswordAfterReset = await pwaOldPasswordClient.PostAsJsonAsync("/api/auth/login", new
            {
                login = createdWorker.Email,
                password = createdWorker.GeneratedPassword,
            });
            Assert.Equal(HttpStatusCode.Unauthorized, oldWorkerPasswordAfterReset.StatusCode);
        }

        using (var workerPwaSessionAfterReset = await _fixture.Factory.LoginAsCookieSession(
                   createdWorker.Email,
                   resetWorkerPayload.GeneratedPassword,
                   browserSurface: "pwa"))
        {
            Assert.Equal("Pracownik", workerPwaSessionAfterReset.OrdersRole);
        }

        var updateWorkerToExistingIamLogin = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/workers/{createdWorker.WorkerId}",
            new
            {
                firstName = "Alicja",
                lastName = "Monter",
                phone = "+48 700 999 000",
                email = seeded.PartnerLogin,
            });
        Assert.Equal(HttpStatusCode.Conflict, updateWorkerToExistingIamLogin.StatusCode);
        var updateWorkerToExistingIamLoginPayload = await updateWorkerToExistingIamLogin.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(updateWorkerToExistingIamLoginPayload);
        Assert.Equal("VALIDATION_LOGIN_DUPLICATE", updateWorkerToExistingIamLoginPayload.Code);

        var updatedWorkerEmail = $"worker_updated_{Guid.NewGuid():N}@example.com";
        var updateWorker = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/workers/{createdWorker.WorkerId}",
            new
            {
                firstName = "Alicja",
                lastName = "Monter",
                phone = "+48 700 999 000",
                email = updatedWorkerEmail,
            });
        Assert.Equal(HttpStatusCode.OK, updateWorker.StatusCode);

        using (var pwaOldWorkerLoginClient = _fixture.Factory.CreateCookieSessionClient("pwa"))
        {
            var oldWorkerLoginAfterUpdate = await pwaOldWorkerLoginClient.PostAsJsonAsync("/api/auth/login", new
            {
                login = createdWorker.Email,
                password = resetWorkerPayload.GeneratedPassword,
            });
            Assert.Equal(HttpStatusCode.Unauthorized, oldWorkerLoginAfterUpdate.StatusCode);
        }

        using (var workerPwaSessionAfterUpdate = await _fixture.Factory.LoginAsCookieSession(
                   updatedWorkerEmail,
                   resetWorkerPayload.GeneratedPassword,
                   browserSurface: "pwa"))
        {
            Assert.Equal("Pracownik", workerPwaSessionAfterUpdate.OrdersRole);
            Assert.Equal(seeded.ContractorTenantId, workerPwaSessionAfterUpdate.TenantAccountId);
        }

        var deactivateWorker = await coordinatorClient.PostAsync(
            $"/api/orders-v2/workers/{createdWorker.WorkerId}/deactivate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, deactivateWorker.StatusCode);
        var deactivatedWorker = await deactivateWorker.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(deactivatedWorker);
        Assert.False(deactivatedWorker.IsActive);

        using (var pwaDeactivatedWorkerClient = _fixture.Factory.CreateCookieSessionClient("pwa"))
        {
            var workerLoginAfterDeactivate = await pwaDeactivatedWorkerClient.PostAsJsonAsync("/api/auth/login", new
            {
                login = updatedWorkerEmail,
                password = resetWorkerPayload.GeneratedPassword,
            });
            Assert.Equal(HttpStatusCode.Unauthorized, workerLoginAfterDeactivate.StatusCode);
            var workerLoginAfterDeactivatePayload = await workerLoginAfterDeactivate.Content.ReadFromJsonAsync<ApiErrorResponse>();
            Assert.NotNull(workerLoginAfterDeactivatePayload);
            Assert.Equal("INVALID_CREDENTIALS", workerLoginAfterDeactivatePayload.Code);
        }

        var resetInactiveWorker = await coordinatorClient.PostAsync(
            $"/api/orders-v2/workers/{createdWorker.WorkerId}/reset-password",
            content: null);
        Assert.Equal(HttpStatusCode.Conflict, resetInactiveWorker.StatusCode);
        var resetInactiveWorkerPayload = await resetInactiveWorker.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(resetInactiveWorkerPayload);
        Assert.Equal("WORKER_INACTIVE", resetInactiveWorkerPayload.Code);

        var deactivateSubcontractor = await coordinatorClient.PostAsync(
            $"/api/orders-v2/subcontractors/{createdSubcontractor.SubcontractorId}/deactivate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, deactivateSubcontractor.StatusCode);
        var deactivatedSubcontractor = await deactivateSubcontractor.Content.ReadFromJsonAsync<OrderV2SubcontractorResponse>();
        Assert.NotNull(deactivatedSubcontractor);
        Assert.False(deactivatedSubcontractor.IsActive);

        var resetInactiveSubcontractor = await coordinatorClient.PostAsync(
            $"/api/orders-v2/subcontractors/{createdSubcontractor.SubcontractorId}/reset-password",
            content: null);
        Assert.Equal(HttpStatusCode.Conflict, resetInactiveSubcontractor.StatusCode);
        var resetInactiveSubcontractorPayload = await resetInactiveSubcontractor.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(resetInactiveSubcontractorPayload);
        Assert.Equal("SUBCONTRACTOR_INACTIVE", resetInactiveSubcontractorPayload.Code);

        var loginAfterDeactivate = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = updatedSubcontractorEmail,
            password = resetPayload.GeneratedPassword,
        });
        Assert.Equal(HttpStatusCode.Unauthorized, loginAfterDeactivate.StatusCode);
        var loginAfterDeactivatePayload = await loginAfterDeactivate.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(loginAfterDeactivatePayload);
        Assert.Equal("INVALID_CREDENTIALS", loginAfterDeactivatePayload.Code);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var account = await db.Set<AccountEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Login == updatedSubcontractorEmail);
            Assert.NotNull(account);
            Assert.Equal(AccountRole.Contractor, account.Role);
            Assert.Equal(AccountStatus.Deactivated, account.Status);

            var profile = await db.Set<OrderV2ActorProfileEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.AccountId == account.Id);
            Assert.NotNull(profile);
            Assert.Equal("Podwykonawca", profile.OrdersRole);
            Assert.Equal(seeded.ContractorTenantId, profile.TenantAccountId);
            Assert.False(profile.IsActive);

            var subcontractor = await db.Set<OrderV2SubcontractorEntity>().AsNoTracking()
                .SingleOrDefaultAsync(x => x.Id == createdSubcontractor.SubcontractorId);
            Assert.NotNull(subcontractor);
            Assert.Equal(account.Id, subcontractor.AccountId);
            Assert.Equal(updatedSubcontractorEmail, subcontractor.Email);

            var workerAccount = await db.Set<AccountEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Login == updatedWorkerEmail);
            Assert.NotNull(workerAccount);
            Assert.Equal(AccountRole.Contractor, workerAccount.Role);
            Assert.Equal(AccountKind.OrdersActor, workerAccount.AccountKind);
            Assert.Equal(AccountStatus.Deactivated, workerAccount.Status);

            var workerProfile = await db.Set<OrderV2ActorProfileEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.AccountId == workerAccount.Id);
            Assert.NotNull(workerProfile);
            Assert.Equal("Pracownik", workerProfile.OrdersRole);
            Assert.Equal(seeded.ContractorTenantId, workerProfile.TenantAccountId);
            Assert.False(workerProfile.IsActive);
        }
    }


    [Fact]
    public async Task Tenant_owners_can_manage_specialists_and_coordinators_within_orders_v2_modules()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var clientOwnerToken = await Login(seeded.ClientOwnerLogin, "HASLO1");
        var contractorOwnerToken = await Login(seeded.ContractorOwnerLogin, "HASLO3");

        using var clientOwnerClient = CreateAuthedClient(clientOwnerToken);
        using var contractorOwnerClient = CreateAuthedClient(contractorOwnerToken);

        var specialistLogin = $"specialist_ui_{Guid.NewGuid():N}@example.com";
        var createSpecialist = await clientOwnerClient.PostAsJsonAsync("/api/orders-v2/specialists", new
        {
            firstName = "Anna",
            lastName = "Specjalistka",
            phone = "+48 700 510 100",
            email = specialistLogin,
        });

        Assert.Equal(HttpStatusCode.Created, createSpecialist.StatusCode);
        var createdSpecialist = await createSpecialist.Content.ReadFromJsonAsync<OrderV2ManagedUserResponse>();
        Assert.NotNull(createdSpecialist);
        Assert.Equal("Anna", createdSpecialist.FirstName);
        Assert.Equal("Specjalistka", createdSpecialist.LastName);
        Assert.Equal("+48 700 510 100", createdSpecialist.Phone);
        Assert.Equal(specialistLogin, createdSpecialist.Email);
        Assert.Equal("Specjalista", createdSpecialist.OrdersRole);
        Assert.True(createdSpecialist.IsActive);

        var specialists = await clientOwnerClient.GetFromJsonAsync<List<OrderV2ManagedUserResponse>>("/api/orders-v2/specialists?includeInactive=true");
        Assert.NotNull(specialists);
        Assert.Contains(specialists, x =>
            x.AccountId == createdSpecialist.AccountId
            && x.FirstName == "Anna"
            && x.LastName == "Specjalistka"
            && x.Phone == "+48 700 510 100"
            && x.Email == specialistLogin
            && x.IsActive);

        var resetSpecialistPassword = await clientOwnerClient.PostAsync($"/api/orders-v2/specialists/{createdSpecialist.AccountId}/reset-password", content: null);
        Assert.Equal(HttpStatusCode.OK, resetSpecialistPassword.StatusCode);
        var resetSpecialistPayload = await resetSpecialistPassword.Content.ReadFromJsonAsync<GeneratedPasswordResponse>();
        Assert.NotNull(resetSpecialistPayload);
        Assert.False(string.IsNullOrWhiteSpace(resetSpecialistPayload.GeneratedPassword));

        var specialistLoginResponse = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = specialistLogin,
            password = resetSpecialistPayload.GeneratedPassword,
        });
        Assert.Equal(HttpStatusCode.OK, specialistLoginResponse.StatusCode);
        var specialistLoginPayload = await specialistLoginResponse.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(specialistLoginPayload);
        Assert.Equal("Specjalista", specialistLoginPayload.OrdersRole);
        Assert.Equal(seeded.ClientTenantId, specialistLoginPayload.TenantAccountId);

        var deactivateSpecialist = await clientOwnerClient.PostAsync($"/api/orders-v2/specialists/{createdSpecialist.AccountId}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.OK, deactivateSpecialist.StatusCode);
        var deactivatedSpecialist = await deactivateSpecialist.Content.ReadFromJsonAsync<OrderV2ManagedUserResponse>();
        Assert.NotNull(deactivatedSpecialist);
        Assert.False(deactivatedSpecialist.IsActive);

        var coordinatorLogin = $"coordinator_ui_{Guid.NewGuid():N}@example.com";
        var createCoordinator = await contractorOwnerClient.PostAsJsonAsync("/api/orders-v2/coordinators", new
        {
            firstName = "Konrad",
            lastName = "Koordynator",
            phone = "+48 700 520 100",
            email = coordinatorLogin,
        });

        Assert.Equal(HttpStatusCode.Created, createCoordinator.StatusCode);
        var createdCoordinator = await createCoordinator.Content.ReadFromJsonAsync<OrderV2ManagedUserResponse>();
        Assert.NotNull(createdCoordinator);
        Assert.Equal("Konrad", createdCoordinator.FirstName);
        Assert.Equal("Koordynator", createdCoordinator.LastName);
        Assert.Equal("+48 700 520 100", createdCoordinator.Phone);
        Assert.Equal(coordinatorLogin, createdCoordinator.Email);
        Assert.Equal("Koordynator", createdCoordinator.OrdersRole);
        Assert.True(createdCoordinator.IsActive);

        var coordinators = await contractorOwnerClient.GetFromJsonAsync<List<OrderV2ManagedUserResponse>>("/api/orders-v2/coordinators?includeInactive=true");
        Assert.NotNull(coordinators);
        Assert.Contains(coordinators, x =>
            x.AccountId == createdCoordinator.AccountId
            && x.FirstName == "Konrad"
            && x.LastName == "Koordynator"
            && x.Phone == "+48 700 520 100"
            && x.Email == coordinatorLogin
            && x.IsActive);

        var resetCoordinatorPassword = await contractorOwnerClient.PostAsync($"/api/orders-v2/coordinators/{createdCoordinator.AccountId}/reset-password", content: null);
        Assert.Equal(HttpStatusCode.OK, resetCoordinatorPassword.StatusCode);
        var resetCoordinatorPayload = await resetCoordinatorPassword.Content.ReadFromJsonAsync<GeneratedPasswordResponse>();
        Assert.NotNull(resetCoordinatorPayload);
        Assert.False(string.IsNullOrWhiteSpace(resetCoordinatorPayload.GeneratedPassword));

        var coordinatorLoginResponse = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            login = coordinatorLogin,
            password = resetCoordinatorPayload.GeneratedPassword,
        });
        Assert.Equal(HttpStatusCode.OK, coordinatorLoginResponse.StatusCode);
        var coordinatorLoginPayload = await coordinatorLoginResponse.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(coordinatorLoginPayload);
        Assert.Equal("Koordynator", coordinatorLoginPayload.OrdersRole);
        Assert.Equal(seeded.ContractorTenantId, coordinatorLoginPayload.TenantAccountId);

        var deactivateCoordinator = await contractorOwnerClient.PostAsync($"/api/orders-v2/coordinators/{createdCoordinator.AccountId}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.OK, deactivateCoordinator.StatusCode);
        var deactivatedCoordinator = await deactivateCoordinator.Content.ReadFromJsonAsync<OrderV2ManagedUserResponse>();
        Assert.NotNull(deactivatedCoordinator);
        Assert.False(deactivatedCoordinator.IsActive);
    }


    [Fact]
    public async Task Cadrowe_modules_enforce_tenant_and_role_boundaries()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var outsiderCoordinatorToken = await Login(seeded.OutsiderCoordinatorLogin, "HASLO8");
        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");

        using var specialistClient = CreateAuthedClient(specialistToken);
        using var outsiderCoordinatorClient = CreateAuthedClient(outsiderCoordinatorToken);
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);

        var specialistCreateSubcontractor = await specialistClient.PostAsJsonAsync("/api/orders-v2/subcontractors", new
        {
            firstName = "Denied",
            lastName = "ByRole",
            phone = "+48 600 123 123",
            email = $"denied_{Guid.NewGuid():N}@example.com",
            password = "HASLO-DENIED",
        });
        Assert.Equal(HttpStatusCode.Forbidden, specialistCreateSubcontractor.StatusCode);
        var specialistPayload = await specialistCreateSubcontractor.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(specialistPayload);
        Assert.Equal("PERMISSION_DENIED", specialistPayload.Code);

        var outsiderEdit = await outsiderCoordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/subcontractors/{seeded.SubcontractorId}",
            new
            {
                firstName = "Outside",
                lastName = "Coordinator",
                phone = "+48 600 777 888",
                email = $"podwykonawca_outside_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.Forbidden, outsiderEdit.StatusCode);
        var outsiderPayload = await outsiderEdit.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(outsiderPayload);
        Assert.Equal("TENANT_SCOPE_VIOLATION", outsiderPayload.Code);

        var subcontractorListForeignWorkers = await subcontractorClient.GetAsync("/api/orders-v2/workers?includeInactive=true");
        Assert.Equal(HttpStatusCode.Forbidden, subcontractorListForeignWorkers.StatusCode);
        var subcontractorPayload = await subcontractorListForeignWorkers.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(subcontractorPayload);
        Assert.Equal("PERMISSION_DENIED", subcontractorPayload.Code);
    }


    [Fact]
    public async Task Specialist_can_list_executor_companies_and_endpoint_denies_other_roles()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await DisableActiveContract(seeded);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var beforeActivationResponse = await specialistClient.GetAsync("/api/orders-v2/executor-companies");
        Assert.Equal(HttpStatusCode.OK, beforeActivationResponse.StatusCode);
        var beforeActivationCompanies = await beforeActivationResponse.Content.ReadFromJsonAsync<List<OrderV2ExecutorCompanyResponse>>();
        Assert.NotNull(beforeActivationCompanies);
        Assert.Empty(beforeActivationCompanies);

        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 10);

        var specialistResponse = await specialistClient.GetAsync("/api/orders-v2/executor-companies");
        Assert.Equal(HttpStatusCode.OK, specialistResponse.StatusCode);
        var companies = await specialistResponse.Content.ReadFromJsonAsync<List<OrderV2ExecutorCompanyResponse>>();
        Assert.NotNull(companies);
        Assert.Contains(companies, x => x.AccountId == seeded.ContractorTenantId);

        var coordinatorDenied = await coordinatorClient.GetAsync("/api/orders-v2/executor-companies");
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorDenied.StatusCode);
        var deniedPayload = await coordinatorDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(deniedPayload);
        Assert.Equal("PERMISSION_DENIED", deniedPayload.Code);
    }


    [Fact]
    public async Task Partner_update_and_deactivate_endpoints_cover_happy_validation_and_scope_errors()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createPartner = await specialistClient.PostAsJsonAsync("/api/orders-v2/partners", new
        {
            firstName = "Partner",
            lastName = "DoEdycji",
            phone = "+48 500 101 202",
            email = $"partner_update_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createPartner.StatusCode);
        var createdPartner = await createPartner.Content.ReadFromJsonAsync<OrderV2PartnerCreateResponse>();
        Assert.NotNull(createdPartner);

        var updatePartner = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/partners/{createdPartner.PartnerId}",
            new
            {
                firstName = "Partner",
                lastName = "PoEdycji",
                phone = "+48 500 101 203",
                email = $"partner_updated_{Guid.NewGuid():N}@example.com",
                password = "NEW-PASS-1",
            });
        Assert.Equal(HttpStatusCode.OK, updatePartner.StatusCode);
        var updatedPartner = await updatePartner.Content.ReadFromJsonAsync<OrderV2PartnerResponse>();
        Assert.NotNull(updatedPartner);
        Assert.Equal("PoEdycji", updatedPartner.LastName);

        var updateValidation = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/partners/{createdPartner.PartnerId}",
            new
            {
                firstName = "",
                lastName = "Invalid",
                phone = "+48 500 101 204",
                email = $"partner_invalid_{Guid.NewGuid():N}@example.com",
                password = "NEW-PASS-2",
            });
        Assert.Equal(HttpStatusCode.BadRequest, updateValidation.StatusCode);
        var updateValidationPayload = await updateValidation.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(updateValidationPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", updateValidationPayload.Code);

        var updateNotFound = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/partners/{Guid.NewGuid()}",
            new
            {
                firstName = "Missing",
                lastName = "Partner",
                phone = "+48 500 101 205",
                email = $"partner_missing_{Guid.NewGuid():N}@example.com",
                password = "NEW-PASS-3",
            });
        Assert.Equal(HttpStatusCode.NotFound, updateNotFound.StatusCode);
        var updateNotFoundPayload = await updateNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(updateNotFoundPayload);
        Assert.Equal("PARTNER_NOT_FOUND", updateNotFoundPayload.Code);

        var coordinatorUpdateDenied = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/partners/{createdPartner.PartnerId}",
            new
            {
                firstName = "Denied",
                lastName = "Role",
                phone = "+48 500 101 206",
                email = $"partner_denied_{Guid.NewGuid():N}@example.com",
                password = "NEW-PASS-4",
            });
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorUpdateDenied.StatusCode);
        var coordinatorUpdateDeniedPayload = await coordinatorUpdateDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorUpdateDeniedPayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorUpdateDeniedPayload.Code);

        var deactivate = await specialistClient.PostAsync($"/api/orders-v2/partners/{createdPartner.PartnerId}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.OK, deactivate.StatusCode);
        var deactivated = await deactivate.Content.ReadFromJsonAsync<OrderV2PartnerResponse>();
        Assert.NotNull(deactivated);
        Assert.False(deactivated.IsActive);

        var deactivateNotFound = await specialistClient.PostAsync($"/api/orders-v2/partners/{Guid.NewGuid()}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.NotFound, deactivateNotFound.StatusCode);
        var deactivateNotFoundPayload = await deactivateNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(deactivateNotFoundPayload);
        Assert.Equal("PARTNER_NOT_FOUND", deactivateNotFoundPayload.Code);

        var coordinatorDeactivateDenied = await coordinatorClient.PostAsync($"/api/orders-v2/partners/{createdPartner.PartnerId}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorDeactivateDenied.StatusCode);
        var coordinatorDeactivateDeniedPayload = await coordinatorDeactivateDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorDeactivateDeniedPayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorDeactivateDeniedPayload.Code);
    }


    [Fact]
    public async Task Warehouseman_update_and_deactivate_endpoints_cover_happy_validation_and_scope_errors()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createWarehouseman = await specialistClient.PostAsJsonAsync("/api/orders-v2/warehousemen", new
        {
            firstName = "Magazynier",
            lastName = "DoEdycji",
            phone = "+48 500 201 202",
            email = $"warehouseman_update_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createWarehouseman.StatusCode);
        var createdWarehouseman = await createWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanCreateResponse>();
        Assert.NotNull(createdWarehouseman);

        var updateWarehouseman = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/warehousemen/{createdWarehouseman.WarehousemanId}",
            new
            {
                firstName = "Magazynier",
                lastName = "PoEdycji",
                phone = "+48 500 201 203",
                email = $"warehouseman_updated_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.OK, updateWarehouseman.StatusCode);
        var updatedWarehouseman = await updateWarehouseman.Content.ReadFromJsonAsync<OrderV2WarehousemanResponse>();
        Assert.NotNull(updatedWarehouseman);
        Assert.Equal("PoEdycji", updatedWarehouseman.LastName);

        var updateValidation = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/warehousemen/{createdWarehouseman.WarehousemanId}",
            new
            {
                firstName = "",
                lastName = "Invalid",
                phone = "+48 500 201 204",
                email = $"warehouseman_invalid_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.BadRequest, updateValidation.StatusCode);
        var updateValidationPayload = await updateValidation.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(updateValidationPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", updateValidationPayload.Code);

        var updateNotFound = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/warehousemen/{Guid.NewGuid()}",
            new
            {
                firstName = "Missing",
                lastName = "Warehouseman",
                phone = "+48 500 201 205",
                email = $"warehouseman_missing_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.NotFound, updateNotFound.StatusCode);
        var updateNotFoundPayload = await updateNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(updateNotFoundPayload);
        Assert.Equal("WAREHOUSEMAN_NOT_FOUND", updateNotFoundPayload.Code);

        var coordinatorUpdateDenied = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/warehousemen/{createdWarehouseman.WarehousemanId}",
            new
            {
                firstName = "Denied",
                lastName = "Role",
                phone = "+48 500 201 206",
                email = $"warehouseman_denied_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorUpdateDenied.StatusCode);
        var coordinatorUpdateDeniedPayload = await coordinatorUpdateDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorUpdateDeniedPayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorUpdateDeniedPayload.Code);

        var deactivate = await specialistClient.PostAsync($"/api/orders-v2/warehousemen/{createdWarehouseman.WarehousemanId}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.OK, deactivate.StatusCode);
        var deactivated = await deactivate.Content.ReadFromJsonAsync<OrderV2WarehousemanResponse>();
        Assert.NotNull(deactivated);
        Assert.False(deactivated.IsActive);

        var deactivateNotFound = await specialistClient.PostAsync($"/api/orders-v2/warehousemen/{Guid.NewGuid()}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.NotFound, deactivateNotFound.StatusCode);
        var deactivateNotFoundPayload = await deactivateNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(deactivateNotFoundPayload);
        Assert.Equal("WAREHOUSEMAN_NOT_FOUND", deactivateNotFoundPayload.Code);

        var coordinatorDeactivateDenied = await coordinatorClient.PostAsync($"/api/orders-v2/warehousemen/{createdWarehouseman.WarehousemanId}/deactivate", content: null);
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorDeactivateDenied.StatusCode);
        var coordinatorDeactivateDeniedPayload = await coordinatorDeactivateDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorDeactivateDeniedPayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorDeactivateDeniedPayload.Code);
    }


    [Fact]
    public async Task Managed_user_update_endpoints_cover_happy_not_found_validation_and_denied()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var clientOwnerToken = await Login(seeded.ClientOwnerLogin, "HASLO1");
        var contractorOwnerToken = await Login(seeded.ContractorOwnerLogin, "HASLO3");
        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var clientOwnerClient = CreateAuthedClient(clientOwnerToken);
        using var contractorOwnerClient = CreateAuthedClient(contractorOwnerToken);
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var specialistLogin = $"specialist_update_{Guid.NewGuid():N}@example.com";
        var createSpecialist = await clientOwnerClient.PostAsJsonAsync("/api/orders-v2/specialists", new
        {
            firstName = "Specjalista",
            lastName = "Update",
            phone = "+48 700 530 100",
            email = specialistLogin,
        });
        Assert.Equal(HttpStatusCode.Created, createSpecialist.StatusCode);
        var createdSpecialist = await createSpecialist.Content.ReadFromJsonAsync<OrderV2ManagedUserResponse>();
        Assert.NotNull(createdSpecialist);

        var specialistUpdate = await clientOwnerClient.PutAsJsonAsync(
            $"/api/orders-v2/specialists/{createdSpecialist.AccountId}",
            new
            {
                firstName = "Specjalista",
                lastName = "Update Edited",
                phone = "+48 700 530 101",
                email = $"specialist_update_edited_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.OK, specialistUpdate.StatusCode);

        var specialistValidation = await clientOwnerClient.PutAsJsonAsync(
            $"/api/orders-v2/specialists/{createdSpecialist.AccountId}",
            new
            {
                firstName = "",
                lastName = "Update",
                phone = "+48 700 530 102",
                email = $"specialist_update_invalid_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.BadRequest, specialistValidation.StatusCode);
        var specialistValidationPayload = await specialistValidation.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(specialistValidationPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", specialistValidationPayload.Code);

        var specialistNotFound = await clientOwnerClient.PutAsJsonAsync(
            $"/api/orders-v2/specialists/{Guid.NewGuid()}",
            new
            {
                firstName = "Missing",
                lastName = "Specialist",
                phone = "+48 700 530 103",
                email = $"missing_specialist_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.NotFound, specialistNotFound.StatusCode);
        var specialistNotFoundPayload = await specialistNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(specialistNotFoundPayload);
        Assert.Equal("MANAGED_USER_NOT_FOUND", specialistNotFoundPayload.Code);

        var specialistDenied = await specialistClient.PutAsJsonAsync(
            $"/api/orders-v2/specialists/{createdSpecialist.AccountId}",
            new
            {
                firstName = "Denied",
                lastName = "Specialist",
                phone = "+48 700 530 104",
                email = $"specialist_denied_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.Forbidden, specialistDenied.StatusCode);
        var specialistDeniedPayload = await specialistDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(specialistDeniedPayload);
        Assert.Equal("PERMISSION_DENIED", specialistDeniedPayload.Code);

        var coordinatorLogin = $"coordinator_update_{Guid.NewGuid():N}@example.com";
        var createCoordinator = await contractorOwnerClient.PostAsJsonAsync("/api/orders-v2/coordinators", new
        {
            firstName = "Koordynator",
            lastName = "Update",
            phone = "+48 700 540 100",
            email = coordinatorLogin,
        });
        Assert.Equal(HttpStatusCode.Created, createCoordinator.StatusCode);
        var createdCoordinator = await createCoordinator.Content.ReadFromJsonAsync<OrderV2ManagedUserResponse>();
        Assert.NotNull(createdCoordinator);

        var coordinatorUpdate = await contractorOwnerClient.PutAsJsonAsync(
            $"/api/orders-v2/coordinators/{createdCoordinator.AccountId}",
            new
            {
                firstName = "Koordynator",
                lastName = "Update Edited",
                phone = "+48 700 540 101",
                email = $"coordinator_update_edited_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.OK, coordinatorUpdate.StatusCode);

        var coordinatorNotFound = await contractorOwnerClient.PutAsJsonAsync(
            $"/api/orders-v2/coordinators/{Guid.NewGuid()}",
            new
            {
                firstName = "Missing",
                lastName = "Coordinator",
                phone = "+48 700 540 102",
                email = $"missing_coordinator_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.NotFound, coordinatorNotFound.StatusCode);
        var coordinatorNotFoundPayload = await coordinatorNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorNotFoundPayload);
        Assert.Equal("MANAGED_USER_NOT_FOUND", coordinatorNotFoundPayload.Code);

        var coordinatorDenied = await coordinatorClient.PutAsJsonAsync(
            $"/api/orders-v2/coordinators/{createdCoordinator.AccountId}",
            new
            {
                firstName = "Denied",
                lastName = "Coordinator",
                phone = "+48 700 540 103",
                email = $"coordinator_denied_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorDenied.StatusCode);
        var coordinatorDeniedPayload = await coordinatorDenied.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorDeniedPayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorDeniedPayload.Code);
    }


    [Fact]
    public async Task Subcontractor_worker_module_endpoints_cover_happy_validation_not_found_and_denied()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var subcontractorToken = await Login(seeded.SubcontractorLogin, "HASLO5");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var subcontractorClient = CreateAuthedClient(subcontractorToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var initialList = await subcontractorClient.GetAsync("/api/orders-v2/subcontractor/workers");
        Assert.Equal(HttpStatusCode.OK, initialList.StatusCode);

        var createOwnWorker = await subcontractorClient.PostAsJsonAsync("/api/orders-v2/subcontractor/workers", new
        {
            firstName = "Own",
            lastName = "Worker",
            phone = "+48 701 200 300",
            email = $"own_worker_{Guid.NewGuid():N}@example.com",
        });
        Assert.Equal(HttpStatusCode.Created, createOwnWorker.StatusCode);
        var createdOwnWorker = await createOwnWorker.Content.ReadFromJsonAsync<OrderV2WorkerCreateResponse>();
        Assert.NotNull(createdOwnWorker);
        Assert.False(string.IsNullOrWhiteSpace(createdOwnWorker.GeneratedPassword));

        using (var ownWorkerPwaSession = await _fixture.Factory.LoginAsCookieSession(
                   createdOwnWorker.Email,
                   createdOwnWorker.GeneratedPassword,
                   browserSurface: "pwa"))
        {
            Assert.Equal("Contractor", ownWorkerPwaSession.Role);
            Assert.Equal("OrdersActor", ownWorkerPwaSession.AccountKind);
            Assert.Equal("Pracownik", ownWorkerPwaSession.OrdersRole);
            Assert.Equal(seeded.ContractorTenantId, ownWorkerPwaSession.TenantAccountId);
        }

        var listOwnWorkers = await subcontractorClient.GetAsync("/api/orders-v2/subcontractor/workers?includeInactive=true");
        Assert.Equal(HttpStatusCode.OK, listOwnWorkers.StatusCode);
        var listedOwnWorkers = await listOwnWorkers.Content.ReadFromJsonAsync<List<OrderV2WorkerResponse>>();
        Assert.NotNull(listedOwnWorkers);
        Assert.Contains(listedOwnWorkers, x => x.WorkerId == createdOwnWorker.WorkerId);

        var updateOwnWorkerToExistingIamLogin = await subcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/subcontractor/workers/{createdOwnWorker.WorkerId}",
            new
            {
                firstName = "OwnEdited",
                lastName = "Worker",
                phone = "+48 701 200 301",
                email = seeded.PartnerLogin,
            });
        Assert.Equal(HttpStatusCode.Conflict, updateOwnWorkerToExistingIamLogin.StatusCode);
        var updateOwnWorkerToExistingIamLoginPayload = await updateOwnWorkerToExistingIamLogin.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(updateOwnWorkerToExistingIamLoginPayload);
        Assert.Equal("VALIDATION_LOGIN_DUPLICATE", updateOwnWorkerToExistingIamLoginPayload.Code);

        var updatedOwnWorkerEmail = $"own_worker_edited_{Guid.NewGuid():N}@example.com";
        var updateOwnWorker = await subcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/subcontractor/workers/{createdOwnWorker.WorkerId}",
            new
            {
                firstName = "OwnEdited",
                lastName = "Worker",
                phone = "+48 701 200 301",
                email = updatedOwnWorkerEmail,
            });
        Assert.Equal(HttpStatusCode.OK, updateOwnWorker.StatusCode);

        using (var pwaOwnWorkerOldLoginClient = _fixture.Factory.CreateCookieSessionClient("pwa"))
        {
            var oldOwnWorkerLogin = await pwaOwnWorkerOldLoginClient.PostAsJsonAsync("/api/auth/login", new
            {
                login = createdOwnWorker.Email,
                password = createdOwnWorker.GeneratedPassword,
            });
            Assert.Equal(HttpStatusCode.Unauthorized, oldOwnWorkerLogin.StatusCode);
        }

        using (var ownWorkerPwaSessionAfterUpdate = await _fixture.Factory.LoginAsCookieSession(
                   updatedOwnWorkerEmail,
                   createdOwnWorker.GeneratedPassword,
                   browserSurface: "pwa"))
        {
            Assert.Equal("Pracownik", ownWorkerPwaSessionAfterUpdate.OrdersRole);
            Assert.Equal(seeded.ContractorTenantId, ownWorkerPwaSessionAfterUpdate.TenantAccountId);
        }

        var resetOwnWorker = await subcontractorClient.PostAsync(
            $"/api/orders-v2/subcontractor/workers/{createdOwnWorker.WorkerId}/reset-password",
            content: null);
        Assert.Equal(HttpStatusCode.OK, resetOwnWorker.StatusCode);
        var resetOwnWorkerPayload = await resetOwnWorker.Content.ReadFromJsonAsync<GeneratedPasswordResponse>();
        Assert.NotNull(resetOwnWorkerPayload);
        Assert.False(string.IsNullOrWhiteSpace(resetOwnWorkerPayload.GeneratedPassword));

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var workerEntity = await db.Set<OrderV2WorkerEntity>()
                .AsNoTracking()
                .SingleOrDefaultAsync(x => x.Id == createdOwnWorker.WorkerId);

            Assert.NotNull(workerEntity);
            Assert.False(string.IsNullOrWhiteSpace(workerEntity.PasswordHash));
            Assert.False(passwordHasher.VerifyHashedPassword(workerEntity.PasswordHash!, createdOwnWorker.GeneratedPassword));
            Assert.True(passwordHasher.VerifyHashedPassword(workerEntity.PasswordHash!, resetOwnWorkerPayload.GeneratedPassword));

            var account = await db.Set<AccountEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Login == updatedOwnWorkerEmail);
            Assert.NotNull(account);
            Assert.Equal(AccountRole.Contractor, account.Role);
            Assert.Equal(AccountKind.OrdersActor, account.AccountKind);
            Assert.Equal(AccountStatus.Active, account.Status);
            Assert.False(passwordHasher.VerifyHashedPassword(account.PasswordHash, createdOwnWorker.GeneratedPassword));
            Assert.True(passwordHasher.VerifyHashedPassword(account.PasswordHash, resetOwnWorkerPayload.GeneratedPassword));

            var profile = await db.Set<OrderV2ActorProfileEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.AccountId == account.Id);
            Assert.NotNull(profile);
            Assert.Equal("Pracownik", profile.OrdersRole);
            Assert.Equal(seeded.ContractorTenantId, profile.TenantAccountId);
            Assert.True(profile.IsActive);
        }

        using (var pwaOwnWorkerOldPasswordClient = _fixture.Factory.CreateCookieSessionClient("pwa"))
        {
            var oldOwnWorkerPassword = await pwaOwnWorkerOldPasswordClient.PostAsJsonAsync("/api/auth/login", new
            {
                login = updatedOwnWorkerEmail,
                password = createdOwnWorker.GeneratedPassword,
            });
            Assert.Equal(HttpStatusCode.Unauthorized, oldOwnWorkerPassword.StatusCode);
        }

        using (var ownWorkerPwaSessionAfterReset = await _fixture.Factory.LoginAsCookieSession(
                   updatedOwnWorkerEmail,
                   resetOwnWorkerPayload.GeneratedPassword,
                   browserSurface: "pwa"))
        {
            Assert.Equal("Pracownik", ownWorkerPwaSessionAfterReset.OrdersRole);
        }

        var updateOwnWorkerValidation = await subcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/subcontractor/workers/{createdOwnWorker.WorkerId}",
            new
            {
                firstName = "",
                lastName = "Worker",
                phone = "+48 701 200 302",
                email = $"own_worker_invalid_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.BadRequest, updateOwnWorkerValidation.StatusCode);
        var updateOwnWorkerValidationPayload = await updateOwnWorkerValidation.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(updateOwnWorkerValidationPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", updateOwnWorkerValidationPayload.Code);

        var updateOwnWorkerNotFound = await subcontractorClient.PutAsJsonAsync(
            $"/api/orders-v2/subcontractor/workers/{Guid.NewGuid()}",
            new
            {
                firstName = "Missing",
                lastName = "Worker",
                phone = "+48 701 200 303",
                email = $"own_worker_missing_{Guid.NewGuid():N}@example.com",
            });
        Assert.Equal(HttpStatusCode.NotFound, updateOwnWorkerNotFound.StatusCode);
        var updateOwnWorkerNotFoundPayload = await updateOwnWorkerNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(updateOwnWorkerNotFoundPayload);
        Assert.Equal("WORKER_NOT_FOUND", updateOwnWorkerNotFoundPayload.Code);

        var deactivateOwnWorker = await subcontractorClient.PostAsync(
            $"/api/orders-v2/subcontractor/workers/{createdOwnWorker.WorkerId}/deactivate",
            content: null);
        Assert.Equal(HttpStatusCode.OK, deactivateOwnWorker.StatusCode);
        var deactivatedOwnWorker = await deactivateOwnWorker.Content.ReadFromJsonAsync<OrderV2WorkerResponse>();
        Assert.NotNull(deactivatedOwnWorker);
        Assert.False(deactivatedOwnWorker.IsActive);

        using (var pwaOwnWorkerAfterDeactivateClient = _fixture.Factory.CreateCookieSessionClient("pwa"))
        {
            var ownWorkerAfterDeactivate = await pwaOwnWorkerAfterDeactivateClient.PostAsJsonAsync("/api/auth/login", new
            {
                login = updatedOwnWorkerEmail,
                password = resetOwnWorkerPayload.GeneratedPassword,
            });
            Assert.Equal(HttpStatusCode.Unauthorized, ownWorkerAfterDeactivate.StatusCode);
            var ownWorkerAfterDeactivatePayload = await ownWorkerAfterDeactivate.Content.ReadFromJsonAsync<ApiErrorResponse>();
            Assert.NotNull(ownWorkerAfterDeactivatePayload);
            Assert.Equal("INVALID_CREDENTIALS", ownWorkerAfterDeactivatePayload.Code);
        }

        var resetInactiveOwnWorker = await subcontractorClient.PostAsync(
            $"/api/orders-v2/subcontractor/workers/{createdOwnWorker.WorkerId}/reset-password",
            content: null);
        Assert.Equal(HttpStatusCode.Conflict, resetInactiveOwnWorker.StatusCode);
        var resetInactiveOwnWorkerPayload = await resetInactiveOwnWorker.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(resetInactiveOwnWorkerPayload);
        Assert.Equal("WORKER_INACTIVE", resetInactiveOwnWorkerPayload.Code);

        var deactivateOwnWorkerNotFound = await subcontractorClient.PostAsync(
            $"/api/orders-v2/subcontractor/workers/{Guid.NewGuid()}/deactivate",
            content: null);
        Assert.Equal(HttpStatusCode.NotFound, deactivateOwnWorkerNotFound.StatusCode);
        var deactivateOwnWorkerNotFoundPayload = await deactivateOwnWorkerNotFound.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(deactivateOwnWorkerNotFoundPayload);
        Assert.Equal("WORKER_NOT_FOUND", deactivateOwnWorkerNotFoundPayload.Code);

        var coordinatorDeniedList = await coordinatorClient.GetAsync("/api/orders-v2/subcontractor/workers");
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorDeniedList.StatusCode);
        var coordinatorDeniedListPayload = await coordinatorDeniedList.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorDeniedListPayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorDeniedListPayload.Code);

        var coordinatorDeniedDeactivate = await coordinatorClient.PostAsync(
            $"/api/orders-v2/subcontractor/workers/{createdOwnWorker.WorkerId}/deactivate",
            content: null);
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorDeniedDeactivate.StatusCode);
        var coordinatorDeniedDeactivatePayload = await coordinatorDeniedDeactivate.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorDeniedDeactivatePayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorDeniedDeactivatePayload.Code);

        var coordinatorDeniedReset = await coordinatorClient.PostAsync(
            $"/api/orders-v2/subcontractor/workers/{createdOwnWorker.WorkerId}/reset-password",
            content: null);
        Assert.Equal(HttpStatusCode.Forbidden, coordinatorDeniedReset.StatusCode);
        var coordinatorDeniedResetPayload = await coordinatorDeniedReset.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(coordinatorDeniedResetPayload);
        Assert.Equal("PERMISSION_DENIED", coordinatorDeniedResetPayload.Code);
    }


}


