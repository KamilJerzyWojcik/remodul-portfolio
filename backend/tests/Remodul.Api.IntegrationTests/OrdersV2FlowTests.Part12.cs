using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Iam.Infrastructure;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Orders.Infrastructure.Persistence;
using Remodul.Orders.Application.Ports;

namespace Remodul.Api.IntegrationTests;

public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Get_order_returns_client_and_contractor_company_names()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. WorkDocumentation Names 1",
            sapNumber = "SAP-WORK_DOCUMENTATION-NAMES-1",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        var details = await coordinatorClient.GetFromJsonAsync<OrderV2StateResponse>($"/api/orders-v2/orders/{created!.OrderId}");
        Assert.NotNull(details);
        Assert.Equal("Klient Tenant", details!.ClientCompanyName);
        Assert.Equal("Wykonawca Tenant", details.ContractorCompanyName);
    }

    [Fact]
    public async Task Coordinator_work_documentation_approval_is_valid_for_current_fingerprint_and_expires_after_source_change()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Approval 1",
            sapNumber = "SAP-WORK_DOCUMENTATION-APPROVAL-1",
            executionDate = "2026-03-24",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        await PromoteOrderToInvoiceStageWithCurrentGeneratedWorkDocumentation(created.OrderId);

        var approval = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/coordinator-approval",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approval.StatusCode);
        var approvalPayload = await approval.Content.ReadFromJsonAsync<WorkDocumentationApprovalApiResponse>();
        Assert.NotNull(approvalPayload);
        Assert.Equal("approved", approvalPayload.State);
        Assert.True(approvalPayload.IsValid);
        Assert.False(string.IsNullOrWhiteSpace(approvalPayload.ApprovedSourceFingerprint));

        var getApproval = await coordinatorClient.GetFromJsonAsync<WorkDocumentationApprovalApiResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/coordinator-approval");
        Assert.NotNull(getApproval);
        Assert.Equal("approved", getApproval.State);
        Assert.True(getApproval.IsValid);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
            {
                Id = Guid.NewGuid(),
                OrderId = created.OrderId,
                OccurredAt = DateTimeOffset.UtcNow.AddSeconds(1),
                EventType = "ForemanMediaCompleted",
                ActorRole = "Pracownik",
                ActorAccountId = null,
                PayloadJson = """
                    {"mediaId":"after-1","context":"after","clientMediaId":"after-1","storedPath":"/tmp/fake.jpg","contentType":"image/jpeg","size":10}
                    """,
            });
            await db.SaveChangesAsync();
        }

        var invalidApproval = await coordinatorClient.GetFromJsonAsync<WorkDocumentationApprovalApiResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/coordinator-approval");
        Assert.NotNull(invalidApproval);
        Assert.Equal("invalid", invalidApproval.State);
        Assert.False(invalidApproval.IsValid);
    }

    [Fact]
    public async Task WorkDocumentation_fingerprint_does_not_change_when_only_order_stage_changes()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Snapshot 1",
            sapNumber = "SAP-WORK_DOCUMENTATION-SNAPSHOT-1",
            executionDate = "2026-03-26",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var snapshotService = scope.ServiceProvider.GetRequiredService<OrderWorkDocumentationSnapshotService>();

        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == created.OrderId);
        order.BusinessStatus = "WRealizacji";
        order.FormStage = "WRealizacji";
        order.UpdatedAt = DateTimeOffset.UtcNow;

        db.Set<OrderV2ForemanWorkflowStateEntity>().Add(new OrderV2ForemanWorkflowStateEntity
        {
            OrderId = order.Id,
            Version = 3,
            CurrentStep = "after",
            BeforeStatus = "confirmed",
            DuringStatus = "confirmed",
            AfterStatus = "submitted",
            BeforeApprovalState = "approved",
            BeforeSubmittedAt = DateTimeOffset.UtcNow.AddMinutes(-3),
            BeforeApprovedAt = DateTimeOffset.UtcNow.AddMinutes(-2),
            BeforeApprovedByRole = "Koordynator",
            CreatedAt = DateTimeOffset.UtcNow.AddMinutes(-4),
            UpdatedAt = DateTimeOffset.UtcNow.AddMinutes(-1),
        });
        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = order.Id,
            OccurredAt = DateTimeOffset.UtcNow.AddMinutes(-2),
            EventType = "ForemanMediaCompleted",
            ActorRole = "Pracownik",
            ActorAccountId = null,
            PayloadJson = JsonSerializer.Serialize(new
            {
                mediaId = "before-1",
                context = "before",
                clientMediaId = "before-1",
                tagKind = "preset",
                tagValue = "before",
                additionalTags = Array.Empty<string>(),
                storedPath = "/tmp/fake.jpg",
                contentType = "image/jpeg",
                size = 10,
            }),
        });
        await db.SaveChangesAsync();

        var beforeTransition = await snapshotService.Build(order.Id, CancellationToken.None);
        Assert.NotNull(beforeTransition);

        order.BusinessStatus = "WystawianieFaktury";
        order.FormStage = "WystawianieFaktury";
        order.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();

        var afterTransition = await snapshotService.Build(order.Id, CancellationToken.None);
        Assert.NotNull(afterTransition);
        Assert.Equal(beforeTransition!.Fingerprint, afterTransition!.Fingerprint);
    }

    [Fact]
    public async Task WorkDocumentation_fingerprint_changes_when_client_or_contractor_company_name_changes()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        using var specialistClient = CreateAuthedClient(specialistToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Snapshot Names 1",
            sapNumber = "SAP-WORK_DOCUMENTATION-SNAPSHOT-NAMES-1",
            executionDate = "2026-03-26",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var snapshotService = scope.ServiceProvider.GetRequiredService<OrderWorkDocumentationSnapshotService>();

        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == created!.OrderId);
        var initialSnapshot = await snapshotService.Build(order.Id, CancellationToken.None);
        Assert.NotNull(initialSnapshot);

        var clientAccount = await db.Set<AccountEntity>().SingleAsync(x => x.Id == order.ClientAccountId);
        clientAccount.CompanyName = "Klient Tenant Updated";
        await db.SaveChangesAsync();

        var afterClientRename = await snapshotService.Build(order.Id, CancellationToken.None);
        Assert.NotNull(afterClientRename);
        Assert.NotEqual(initialSnapshot!.Fingerprint, afterClientRename!.Fingerprint);

        var contractorAccount = await db.Set<AccountEntity>().SingleAsync(x => x.Id == order.ContractorAccountId);
        contractorAccount.CompanyName = "Wykonawca Tenant Updated";
        await db.SaveChangesAsync();

        var afterContractorRename = await snapshotService.Build(order.Id, CancellationToken.None);
        Assert.NotNull(afterContractorRename);
        Assert.NotEqual(afterClientRename!.Fingerprint, afterContractorRename!.Fingerprint);
    }

    [Fact]
    public async Task Generated_work_documentation_pdf_and_coordinator_approval_become_invalid_after_coordinator_confirms_cro_gas()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. CRO Snapshot 1",
            sapNumber = "SAP-WORK_DOCUMENTATION-CRO-SNAPSHOT-1",
            executionDate = "2026-03-26",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        await PromoteOrderToInvoiceStageWithCurrentGeneratedWorkDocumentation(created.OrderId);

        var approval = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/coordinator-approval",
            content: null);
        Assert.Equal(HttpStatusCode.OK, approval.StatusCode);

        await using (var scope = _fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
            AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
            {
                Id = Guid.NewGuid(),
                OrderId = created.OrderId,
                OccurredAt = DateTimeOffset.UtcNow.AddSeconds(1),
                EventType = "CoordinatorDataCollectionUpdated",
                ActorRole = "Koordynator",
                ActorAccountId = null,
                PayloadJson = JsonSerializer.Serialize(new
                {
                    collectGasForCro = true,
                    subcontractorId = seeded.SubcontractorId,
                    delegated = false,
                    estimatedAmount = "2500",
                    foreman = string.Empty,
                    workers = Array.Empty<object>(),
                    foremanWorkerId = (Guid?)null,
                    workerIds = Array.Empty<Guid>(),
                }),
            });
            AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
            {
                Id = Guid.NewGuid(),
                OrderId = created.OrderId,
                OccurredAt = DateTimeOffset.UtcNow.AddSeconds(2),
                EventType = "CoordinatorCroGasConfirmed",
                ActorRole = "Koordynator",
                ActorAccountId = null,
                PayloadJson = JsonSerializer.Serialize(new
                {
                    quantityKg = "12.5",
                    confirmedAtUtc = DateTimeOffset.UtcNow.AddSeconds(2).ToString("O"),
                    confirmedByUserId = (Guid?)null,
                    nameplatePhoto = new
                    {
                        fileName = "nameplate.jpg",
                        storedPath = "/tmp/nameplate.jpg",
                        contentType = "image/jpeg",
                        completedAtUtc = DateTimeOffset.UtcNow.AddSeconds(2).ToString("O"),
                    },
                    scaleWithCylinderPhoto = new
                    {
                        fileName = "scale.jpg",
                        storedPath = "/tmp/scale.jpg",
                        contentType = "image/jpeg",
                        completedAtUtc = DateTimeOffset.UtcNow.AddSeconds(2).ToString("O"),
                    },
                }),
            });
            await db.SaveChangesAsync();
        }

        var workflow = await coordinatorClient.GetFromJsonAsync<JsonObject>(
            $"/api/orders-v2/orders/{created.OrderId}/foreman-workflow");
        Assert.NotNull(workflow);
        var croGas = workflow["croGas"]?.AsObject();
        Assert.NotNull(croGas);
        Assert.Equal("confirmed_by_coordinator", croGas["status"]?.GetValue<string>());
        Assert.Equal("12.5", croGas["quantityKg"]?.GetValue<string>());
        Assert.True((croGas["revision"]?.GetValue<long>() ?? 0) > 0);
        Assert.Equal("coordinator", croGas["authority"]?.GetValue<string>());
        var croPhotos = croGas["photos"]?.AsObject();
        Assert.NotNull(croPhotos);
        var nameplatePhoto = croPhotos["nameplate"]?.AsObject();
        var scalePhoto = croPhotos["scaleWithCylinder"]?.AsObject();
        Assert.NotNull(nameplatePhoto);
        Assert.NotNull(scalePhoto);
        Assert.Equal(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/cro-gas/nameplate/preview",
            nameplatePhoto["previewUrl"]?.GetValue<string>());
        Assert.Equal(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/cro-gas/scaleWithCylinder/preview",
            scalePhoto["previewUrl"]?.GetValue<string>());

        var generatedPdf = await coordinatorClient.GetFromJsonAsync<JsonObject>(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/generated-pdf");
        Assert.NotNull(generatedPdf);
        Assert.Equal("stale", generatedPdf["status"]?.GetValue<string>());
        Assert.True(generatedPdf["isStale"]?.GetValue<bool>());

        var invalidApproval = await coordinatorClient.GetFromJsonAsync<WorkDocumentationApprovalApiResponse>(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/coordinator-approval");
        Assert.NotNull(invalidApproval);
        Assert.Equal("invalid", invalidApproval.State);
        Assert.False(invalidApproval.IsValid);
    }

    [Fact]
    public async Task Mark_invoice_issued_requires_valid_coordinator_work_documentation_approval()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();
        await EnsureActiveContract(seeded, templateDayOfWeek: 1, leadTimeDays: 7);

        var specialistToken = await Login(seeded.SpecialistLogin, "HASLO2");
        var coordinatorToken = await Login(seeded.CoordinatorLogin, "HASLO4");
        using var specialistClient = CreateAuthedClient(specialistToken);
        using var coordinatorClient = CreateAuthedClient(coordinatorToken);

        var createOrder = await specialistClient.PostAsJsonAsync("/api/orders-v2/orders", new
        {
            orderType = "Demontaz",
            executorCompanyId = seeded.ContractorTenantId,
            partnerId = seeded.PartnerId,
            location = "Warszawa, ul. Approval 2",
            sapNumber = "SAP-WORK_DOCUMENTATION-APPROVAL-2",
            executionDate = "2026-05-25",
        });
        Assert.Equal(HttpStatusCode.Created, createOrder.StatusCode);
        var created = await createOrder.Content.ReadFromJsonAsync<OrderV2StateResponse>();
        Assert.NotNull(created);

        await PromoteOrderToInvoiceStageWithCurrentGeneratedWorkDocumentation(created.OrderId, includeModernizationProtocolApproval: true, includeLegacyWorkDocumentation: false);

        var markWithoutApproval = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/MarkInvoiceIssued",
            content: null);
        Assert.Equal(HttpStatusCode.Conflict, markWithoutApproval.StatusCode);
        var missingApprovalPayload = await markWithoutApproval.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(missingApprovalPayload);
        Assert.Equal("VALIDATION_REQUIRED_FIELD", missingApprovalPayload.Code);
        Assert.NotNull(missingApprovalPayload.FieldErrors);
        Assert.Contains(missingApprovalPayload.FieldErrors, error => error.Field == "workDocumentationApproval");

        var approve = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/work-documentation/coordinator-approval",
            content: null);
        var approvePayload = await approve.Content.ReadAsStringAsync();
        Assert.True(
            approve.StatusCode == HttpStatusCode.OK,
            $"Expected OK when approving coordinator workDocumentation, got {(int)approve.StatusCode} {approve.StatusCode}. Payload: {approvePayload}");

        var markAfterApproval = await coordinatorClient.PostAsync(
            $"/api/orders-v2/orders/{created.OrderId}/transitions/MarkInvoiceIssued",
            content: null);
        Assert.Equal(HttpStatusCode.OK, markAfterApproval.StatusCode);
    }

    private async Task PromoteOrderToInvoiceStageWithCurrentGeneratedWorkDocumentation(
        Guid orderId,
        bool includeModernizationProtocolApproval = false,
        bool includeLegacyWorkDocumentation = false)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var snapshotService = scope.ServiceProvider.GetRequiredService<OrderWorkDocumentationSnapshotService>();
        var documentStorage = scope.ServiceProvider.GetRequiredService<IOrderDocumentStorage>();

        var order = await db.Set<OrderV2OrderEntity>().SingleAsync(x => x.Id == orderId);
        order.BusinessStatus = "WystawianieFaktury";
        order.FormStage = "WystawianieFaktury";
        order.UpdatedAt = DateTimeOffset.UtcNow;

        var snapshot = await snapshotService.Build(orderId, CancellationToken.None);
        Assert.NotNull(snapshot);

        var workDocumentationStoredPath = documentStorage.BuildStoredPath(orderId, "generated-work-documentation", $"work-documentation-current-{Guid.NewGuid():N}.pdf");
        await using (var workDocumentationStream = new MemoryStream("%PDF-1.4\n%%EOF"u8.ToArray()))
        {
            await documentStorage.Save(workDocumentationStoredPath, workDocumentationStream, CancellationToken.None);
        }

        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = DateTimeOffset.UtcNow,
            EventType = "GeneratedWorkDocumentationPdfUpdated",
            ActorRole = "Koordynator",
            ActorAccountId = null,
            PayloadJson = JsonSerializer.Serialize(new
            {
                fileName = "work-documentation-current.pdf",
                storedPath = workDocumentationStoredPath,
                generatedAtUtc = DateTimeOffset.UtcNow.ToString("O"),
                generatedByUserId = (Guid?)null,
                sourceFingerprint = snapshot!.Fingerprint,
                isDraft = false,
            }),
        });

        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = DateTimeOffset.UtcNow,
            EventType = "SettlementSummaryUpdated",
            ActorRole = "Koordynator",
            ActorAccountId = null,
            PayloadJson = JsonSerializer.Serialize(new
            {
                demolitionAmount = "2500",
                workDocumentationPdf = includeLegacyWorkDocumentation ? workDocumentationStoredPath : string.Empty,
                workDocumentationFileName = "legacy-work-documentation.pdf",
                workDocumentationStoredPath = includeLegacyWorkDocumentation ? workDocumentationStoredPath : string.Empty,
                invoiceIssued = "Nie",
            }),
        });

        if (includeModernizationProtocolApproval)
        {
            var protocolStoredPath = documentStorage.BuildStoredPath(
                orderId,
                "generated-modernization-protocol",
                $"protokol-{Guid.NewGuid():N}.pdf");
            await using (var protocolStream = new MemoryStream("%PDF-1.4\n%%EOF"u8.ToArray()))
            {
                await documentStorage.Save(protocolStoredPath, protocolStream, CancellationToken.None);
            }

            var signedProtocolStoredPath = documentStorage.BuildStoredPath(
                orderId,
                "signed-modernization-protocol",
                $"signed-protokol-{Guid.NewGuid():N}.pdf");
            await using (var signedProtocolStream = new MemoryStream("%PDF-1.4\n%%EOF"u8.ToArray()))
            {
                await documentStorage.Save(signedProtocolStoredPath, signedProtocolStream, CancellationToken.None);
            }

            var nowIso = DateTimeOffset.UtcNow.ToString("O");
            AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
            {
                Id = Guid.NewGuid(),
                OrderId = orderId,
                OccurredAt = DateTimeOffset.UtcNow,
                EventType = "ModernizationProtocolUpdated",
                ActorRole = "Koordynator",
                ActorAccountId = null,
                PayloadJson = JsonSerializer.Serialize(new
                {
                    generated = new
                    {
                        fileName = "protokol.pdf",
                        storedPath = protocolStoredPath,
                        generatedAtUtc = nowIso,
                    },
                    signedSubmission = new
                    {
                        submissionId = Guid.NewGuid().ToString(),
                        fileName = "signed-protokol.pdf",
                        storedPath = signedProtocolStoredPath,
                        submittedAtUtc = nowIso,
                        reviewStatus = "approved",
                        approvedAtUtc = nowIso,
                        approvedByAccountId = (Guid?)null,
                    },
                }),
            });
        }

        await db.SaveChangesAsync();
    }

    private sealed record WorkDocumentationApprovalApiResponse(
        string State,
        string? ApprovedAtUtc,
        string? ApprovedByUserId,
        string? ApprovedSourceFingerprint,
        bool IsValid);
}
