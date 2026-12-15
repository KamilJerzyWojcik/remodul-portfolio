using System.Net;
using System.Net.Http.Json;

namespace Remodul.Api.IntegrationTests;

public sealed class ContractTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Client_can_create_contract_in_draft_status_without_contractor_pending_event()
    {
        var prepared = await PreparePartnership();

        var createResponse = await prepared.ClientClient.PostAsJsonAsync($"/api/client/partnerships/{prepared.PartnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });

        Assert.Equal(HttpStatusCode.OK, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<CreateContractResponse>();
        Assert.NotNull(created);
        Assert.Equal("Draft", created.Status);
        Assert.Equal("None", created.PendingAcceptanceByRole);

        var events = await (await prepared.ContractorClient.GetAsync("/api/dashboard/events")).Content.ReadFromJsonAsync<List<DashboardEventResponse>>();
        Assert.NotNull(events);
        Assert.DoesNotContain(events, x => x.EventType == "ContractNeedsAcceptance");
    }

    [Fact]
    public async Task Admin_cannot_create_partnership_for_invalid_client_contractor_role_pair()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var contractor = await CreateAccount(adminClient, "Contractor", "Wykonawca XYZ", $"wykonawca_{suffix}");
        var client = await CreateAccount(adminClient, "Client", "Klient ABC", $"klient_{suffix}");

        var response = await adminClient.PostAsJsonAsync("/api/admin/partnerships", new
        {
            clientAccountId = contractor.AccountId,
            contractorAccountId = client.AccountId,
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_PARTNERSHIP_ROLE_PAIR", payload.Code);
    }

    [Fact]
    public async Task Draft_owner_can_send_contract_and_contractor_sees_needs_acceptance_event()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var send = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null);
        Assert.Equal(HttpStatusCode.NoContent, send.StatusCode);

        var contractAfterSend = await (await prepared.ClientClient.GetAsync($"/api/contracts/{contractId}")).Content.ReadFromJsonAsync<ContractDetailsResponse>();
        Assert.NotNull(contractAfterSend);
        Assert.Equal("Waiting", contractAfterSend.Status);
        Assert.Equal("Contractor", contractAfterSend.PendingAcceptanceByRole);

        var events = await (await prepared.ContractorClient.GetAsync("/api/dashboard/events")).Content.ReadFromJsonAsync<List<DashboardEventResponse>>();
        Assert.NotNull(events);
        Assert.Contains(events, x => x.EventType == "ContractNeedsAcceptance");
    }

    [Fact]
    public async Task Non_owner_cannot_send_draft()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var send = await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/send", content: null);
        Assert.Equal(HttpStatusCode.Forbidden, send.StatusCode);
        var payload = await send.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("CONTRACT_SEND_NOT_ALLOWED", payload.Code);
    }

    [Fact]
    public async Task Accept_contract_requires_pending_role_and_creates_event_for_other_side()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var send = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null);
        Assert.Equal(HttpStatusCode.NoContent, send.StatusCode);

        var acceptAsClient = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/accept", content: null);
        Assert.Equal(HttpStatusCode.Forbidden, acceptAsClient.StatusCode);
        var acceptAsClientPayload = await acceptAsClient.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(acceptAsClientPayload);
        Assert.Equal("CONTRACT_ACCEPT_NOT_ALLOWED", acceptAsClientPayload.Code);

        var acceptAsContractor = await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null);
        Assert.Equal(HttpStatusCode.NoContent, acceptAsContractor.StatusCode);

        var contractAfterAccept = await (await prepared.ContractorClient.GetAsync($"/api/contracts/{contractId}")).Content.ReadFromJsonAsync<ContractDetailsResponse>();
        Assert.NotNull(contractAfterAccept);
        Assert.Equal("Active", contractAfterAccept.Status);
        Assert.Equal("None", contractAfterAccept.PendingAcceptanceByRole);

        var clientEvents = await (await prepared.ClientClient.GetAsync("/api/dashboard/events")).Content.ReadFromJsonAsync<List<DashboardEventResponse>>();
        Assert.NotNull(clientEvents);
        Assert.Contains(clientEvents, x => x.EventType == "ContractAccepted");
    }

    [Fact]
    public async Task Renegotiation_from_waiting_transitions_contract_to_draft_workflow()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var send = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null);
        Assert.Equal(HttpStatusCode.NoContent, send.StatusCode);

        var renegotiate = await prepared.ContractorClient.PostAsJsonAsync($"/api/contracts/{contractId}/request-renegotiation", new
        {
            leadTimeDays = 10,
        });
        Assert.Equal(HttpStatusCode.NoContent, renegotiate.StatusCode);

        var contractAfter = await (await prepared.ContractorClient.GetAsync($"/api/contracts/{contractId}")).Content.ReadFromJsonAsync<ContractDetailsResponse>();
        Assert.NotNull(contractAfter);
        Assert.Equal("Draft", contractAfter.Status);
        Assert.Equal("None", contractAfter.PendingAcceptanceByRole);
        Assert.Equal("Contractor", contractAfter.DraftOwnerRole);
        Assert.True(contractAfter.HasDraft);
    }

    [Fact]
    public async Task Active_contract_with_unsent_renegotiation_draft_still_allows_order_creation()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var send = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null);
        Assert.Equal(HttpStatusCode.NoContent, send.StatusCode);

        var accept = await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null);
        Assert.Equal(HttpStatusCode.NoContent, accept.StatusCode);

        var renegotiateByContractor = await prepared.ContractorClient.PostAsJsonAsync($"/api/contracts/{contractId}/request-renegotiation", new
        {
            leadTimeDays = 10,
        });
        Assert.Equal(HttpStatusCode.NoContent, renegotiateByContractor.StatusCode);

        var list = await (await prepared.ClientClient.GetAsync("/api/client/partnerships")).Content.ReadFromJsonAsync<List<ClientPartnershipResponse>>();
        Assert.NotNull(list);

        var item = Assert.Single(list, x => x.PartnershipId == prepared.PartnershipId);
        Assert.True(item.OrderCreationAllowed);
        Assert.DoesNotContain("contractNegotiation", item.OrderCreationBlockReasons);
    }

    [Fact]
    public async Task Sending_unsent_renegotiation_draft_applies_terms_and_writes_history()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var send = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null);
        Assert.Equal(HttpStatusCode.NoContent, send.StatusCode);

        var accept = await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null);
        Assert.Equal(HttpStatusCode.NoContent, accept.StatusCode);

        var renegotiate = await prepared.ContractorClient.PostAsJsonAsync($"/api/contracts/{contractId}/request-renegotiation", new
        {
            templateDayOfWeek = 3,
            arrivalFrom = "09:00",
            arrivalTo = "10:30",
            leadTimeDays = 10,
        });
        Assert.Equal(HttpStatusCode.NoContent, renegotiate.StatusCode);

        var sendRenegotiation = await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/send", content: null);
        Assert.Equal(HttpStatusCode.NoContent, sendRenegotiation.StatusCode);

        var contractAfter = await (await prepared.ContractorClient.GetAsync($"/api/contracts/{contractId}")).Content.ReadFromJsonAsync<ContractDetailsResponse>();
        Assert.NotNull(contractAfter);
        Assert.Equal("Waiting", contractAfter.Status);
        Assert.Equal("Client", contractAfter.PendingAcceptanceByRole);
        Assert.Equal(3, contractAfter.TemplateDayOfWeek);
        Assert.Equal("09:00", contractAfter.ArrivalFrom);
        Assert.Equal("10:30", contractAfter.ArrivalTo);
        Assert.Equal(10, contractAfter.LeadTimeDays);

        var history = await (await prepared.ContractorClient.GetAsync($"/api/contracts/{contractId}/history")).Content.ReadFromJsonAsync<List<ContractHistoryEntryResponse>>();
        Assert.NotNull(history);
        Assert.Contains(history, x => x.EntryType == "FieldChanged" && x.Field == "TemplateDayOfWeek" && x.OldValue == "1" && x.NewValue == "3" && x.ActorRole == "Contractor");
        Assert.Contains(history, x => x.EntryType == "FieldChanged" && x.Field == "ArrivalFrom" && x.OldValue == "07:00" && x.NewValue == "09:00" && x.ActorRole == "Contractor");
        Assert.Contains(history, x => x.EntryType == "FieldChanged" && x.Field == "ArrivalTo" && x.OldValue == "08:00" && x.NewValue == "10:30" && x.ActorRole == "Contractor");
        Assert.Contains(history, x => x.EntryType == "FieldChanged" && x.Field == "LeadTimeDays" && x.OldValue == "7" && x.NewValue == "10" && x.ActorRole == "Contractor");

        var clientEvents = await (await prepared.ClientClient.GetAsync("/api/dashboard/events")).Content.ReadFromJsonAsync<List<DashboardEventResponse>>();
        Assert.NotNull(clientEvents);
        Assert.Contains(clientEvents, x => x.EventType == "ContractRenegotiationRequested");
    }

    [Fact]
    public async Task Renegotiation_with_invalid_arrival_window_returns_400_invalid_request()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var send = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null);
        Assert.Equal(HttpStatusCode.NoContent, send.StatusCode);

        var accept = await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null);
        Assert.Equal(HttpStatusCode.NoContent, accept.StatusCode);

        var renegotiate = await prepared.ContractorClient.PostAsJsonAsync($"/api/contracts/{contractId}/request-renegotiation", new
        {
            templateDayOfWeek = 3,
            arrivalFrom = "10:30",
            arrivalTo = "09:00",
            leadTimeDays = 10,
        });
        Assert.Equal(HttpStatusCode.BadRequest, renegotiate.StatusCode);

        var payload = await renegotiate.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_REQUEST", payload.Code);
    }

    [Fact]
    public async Task Rejecting_renegotiation_returns_active_and_writes_history_entry()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ContractorClient.PostAsJsonAsync($"/api/contracts/{contractId}/request-renegotiation", new { leadTimeDays = 10 })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/send", content: null)).StatusCode);

        var reject = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/reject-renegotiation", content: null);
        Assert.Equal(HttpStatusCode.NoContent, reject.StatusCode);

        var contractAfter = await (await prepared.ClientClient.GetAsync($"/api/contracts/{contractId}")).Content.ReadFromJsonAsync<ContractDetailsResponse>();
        Assert.NotNull(contractAfter);
        Assert.Equal("Active", contractAfter.Status);
        Assert.Equal("None", contractAfter.PendingAcceptanceByRole);

        var history = await (await prepared.ClientClient.GetAsync($"/api/contracts/{contractId}/history")).Content.ReadFromJsonAsync<List<ContractHistoryEntryResponse>>();
        Assert.NotNull(history);
        Assert.Contains(history, x => x.EntryType == "ContractRenegotiationRejected");
    }

    [Fact]
    public async Task Creating_second_contract_for_same_partnership_returns_409()
    {
        var prepared = await PreparePartnership();

        var r1 = await prepared.ClientClient.PostAsJsonAsync($"/api/client/partnerships/{prepared.PartnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });
        Assert.Equal(HttpStatusCode.OK, r1.StatusCode);

        var r2 = await prepared.ClientClient.PostAsJsonAsync($"/api/client/partnerships/{prepared.PartnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });
        Assert.Equal(HttpStatusCode.Conflict, r2.StatusCode);

        var payload = await r2.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("CONTRACT_ALREADY_EXISTS", payload.Code);
    }

    [Fact]
    public async Task Creating_contract_after_close_restarts_closed_contract_as_draft()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var send = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null);
        Assert.Equal(HttpStatusCode.NoContent, send.StatusCode);

        var accept = await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null);
        Assert.Equal(HttpStatusCode.NoContent, accept.StatusCode);

        var close = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/close", content: null);
        Assert.Equal(HttpStatusCode.NoContent, close.StatusCode);

        var recreate = await prepared.ClientClient.PostAsJsonAsync($"/api/client/partnerships/{prepared.PartnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });
        Assert.Equal(HttpStatusCode.OK, recreate.StatusCode);

        var recreated = await recreate.Content.ReadFromJsonAsync<CreateContractResponse>();
        Assert.NotNull(recreated);
        Assert.Equal(contractId, recreated.ContractId);
        Assert.Equal("Draft", recreated.Status);
        Assert.Equal("None", recreated.PendingAcceptanceByRole);
    }

    [Fact]
    public async Task Close_contract_clears_unsent_renegotiation_draft_fields()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ContractorClient.PostAsJsonAsync($"/api/contracts/{contractId}/request-renegotiation", new
        {
            templateDayOfWeek = 3,
            arrivalFrom = "09:00",
            arrivalTo = "10:30",
            leadTimeDays = 10,
        })).StatusCode);

        var beforeClose = await (await prepared.ClientClient.GetAsync($"/api/contracts/{contractId}")).Content.ReadFromJsonAsync<ContractDetailsResponse>();
        Assert.NotNull(beforeClose);
        Assert.True(beforeClose.HasDraft);
        Assert.Equal("Contractor", beforeClose.DraftOwnerRole);

        var close = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/close", content: null);
        Assert.Equal(HttpStatusCode.NoContent, close.StatusCode);

        var afterClose = await (await prepared.ClientClient.GetAsync($"/api/contracts/{contractId}")).Content.ReadFromJsonAsync<ContractDetailsResponse>();
        Assert.NotNull(afterClose);
        Assert.Equal("Closed", afterClose.Status);
        Assert.False(afterClose.HasDraft);
        Assert.Null(afterClose.DraftOwnerRole);
        Assert.Null(afterClose.DraftTemplateDayOfWeek);
        Assert.Null(afterClose.DraftArrivalFrom);
        Assert.Null(afterClose.DraftArrivalTo);
        Assert.Null(afterClose.DraftLeadTimeDays);
    }

    [Fact]
    public async Task Get_client_partnerships_blocks_order_creation_when_contract_is_not_active()
    {
        var prepared = await PreparePartnership();
        await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        var list = await (await prepared.ClientClient.GetAsync("/api/client/partnerships")).Content.ReadFromJsonAsync<List<ClientPartnershipResponse>>();
        Assert.NotNull(list);

        var item = Assert.Single(list, x => x.PartnershipId == prepared.PartnershipId);
        Assert.False(item.OrderCreationAllowed);
        Assert.Contains("contractNegotiation", item.OrderCreationBlockReasons);
    }

    [Fact]
    public async Task Creating_contract_returns_invalid_time_for_unparseable_time_values()
    {
        var prepared = await PreparePartnership();

        var response = await prepared.ClientClient.PostAsJsonAsync($"/api/client/partnerships/{prepared.PartnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "bad-time",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_TIME", payload.Code);
    }

    [Fact]
    public async Task Creating_contract_returns_field_errors_for_invalid_terms()
    {
        var prepared = await PreparePartnership();

        var response = await prepared.ClientClient.PostAsJsonAsync($"/api/client/partnerships/{prepared.PartnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 8,
            arrivalFrom = "10:00",
            arrivalTo = "09:00",
            leadTimeDays = 6,
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_REQUEST", payload.Code);
        Assert.Contains(payload.FieldErrors, x => x.Field == "templateDayOfWeek");
        Assert.Contains(payload.FieldErrors, x => x.Field == "arrivalFrom");
        Assert.Contains(payload.FieldErrors, x => x.Field == "arrivalTo");
        Assert.Contains(payload.FieldErrors, x => x.Field == "leadTimeDays");
    }

    [Fact]
    public async Task Renegotiation_returns_field_errors_for_invalid_terms()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null)).StatusCode);

        var response = await prepared.ContractorClient.PostAsJsonAsync($"/api/contracts/{contractId}/request-renegotiation", new
        {
            templateDayOfWeek = 0,
            arrivalFrom = "10:30",
            arrivalTo = "09:00",
            leadTimeDays = 6,
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_REQUEST", payload.Code);
        Assert.Contains(payload.FieldErrors, x => x.Field == "templateDayOfWeek");
        Assert.Contains(payload.FieldErrors, x => x.Field == "arrivalFrom");
        Assert.Contains(payload.FieldErrors, x => x.Field == "arrivalTo");
        Assert.Contains(payload.FieldErrors, x => x.Field == "leadTimeDays");
    }

    [Fact]
    public async Task Renegotiation_returns_field_error_when_no_changes_requested()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);

        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/send", content: null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await prepared.ContractorClient.PostAsync($"/api/contracts/{contractId}/accept", content: null)).StatusCode);

        var response = await prepared.ContractorClient.PostAsJsonAsync($"/api/contracts/{contractId}/request-renegotiation", new { });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ApiErrorResponse>();
        Assert.NotNull(payload);
        Assert.Equal("INVALID_REQUEST", payload.Code);
        Assert.Contains(payload.FieldErrors, x => x.Field == "request");
    }

    [Fact]
    public async Task Creating_contract_returns_404_when_partnership_does_not_exist()
    {
        var prepared = await PreparePartnership();

        var response = await prepared.ClientClient.PostAsJsonAsync($"/api/client/partnerships/{Guid.NewGuid()}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("PARTNERSHIP_NOT_FOUND", payload.Code);
    }

    [Fact]
    public async Task Creating_contract_returns_403_for_client_not_in_partnership()
    {
        var prepared = await PreparePartnership();
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var outsiderLogin = $"outsider_client_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);
        var outsider = await CreateAccount(adminClient, "Client", "Outsider Client", outsiderLogin);
        var outsiderToken = await Login(outsiderLogin, outsider.GeneratedPassword);
        using var outsiderClient = CreateAuthedClient(outsiderToken);

        var response = await outsiderClient.PostAsJsonAsync($"/api/client/partnerships/{prepared.PartnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("NOT_AUTHORIZED", payload.Code);
    }

    [Fact]
    public async Task Creating_contract_returns_409_for_archived_partnership()
    {
        var prepared = await PreparePartnership();

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);
        var archive = await adminClient.PostAsync($"/api/admin/partnerships/{prepared.PartnershipId}/archive", content: null);
        Assert.Equal(HttpStatusCode.NoContent, archive.StatusCode);

        var response = await prepared.ClientClient.PostAsJsonAsync($"/api/client/partnerships/{prepared.PartnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("OP_BLOCKED_BY_ARCHIVED_PARTNERSHIP", payload.Code);
    }

    [Theory]
    [InlineData("send")]
    [InlineData("accept")]
    [InlineData("close")]
    [InlineData("reject-renegotiation")]
    [InlineData("request-renegotiation")]
    public async Task Contract_write_endpoints_return_404_for_unknown_contract(string action)
    {
        var prepared = await PreparePartnership();
        var contractId = Guid.NewGuid();

        HttpResponseMessage response;
        if (action == "request-renegotiation")
        {
            response = await prepared.ClientClient.PostAsJsonAsync($"/api/contracts/{contractId}/{action}", new { leadTimeDays = 10 });
        }
        else
        {
            response = await prepared.ClientClient.PostAsync($"/api/contracts/{contractId}/{action}", content: null);
        }

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("CONTRACT_NOT_FOUND", payload.Code);
    }

    [Theory]
    [InlineData("contract")]
    [InlineData("history")]
    public async Task Contract_read_endpoints_return_404_for_unknown_contract(string target)
    {
        var prepared = await PreparePartnership();
        var contractId = Guid.NewGuid();

        var path = target == "history"
            ? $"/api/contracts/{contractId}/history"
            : $"/api/contracts/{contractId}";

        var response = await prepared.ClientClient.GetAsync(path);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(payload);
        Assert.Equal("CONTRACT_NOT_FOUND", payload.Code);
    }

    [Fact]
    public async Task Contract_read_endpoints_return_403_for_outsider_company()
    {
        var prepared = await PreparePartnership();
        var contractId = await CreateDraftContract(prepared.ClientClient, prepared.PartnershipId);
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var outsiderLogin = $"outsider_contractor_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);
        var outsider = await CreateAccount(adminClient, "Contractor", "Outsider Contractor", outsiderLogin);
        var outsiderToken = await Login(outsiderLogin, outsider.GeneratedPassword);
        using var outsiderClient = CreateAuthedClient(outsiderToken);

        var contractResponse = await outsiderClient.GetAsync($"/api/contracts/{contractId}");
        Assert.Equal(HttpStatusCode.Forbidden, contractResponse.StatusCode);
        var contractPayload = await contractResponse.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(contractPayload);
        Assert.Equal("NOT_AUTHORIZED", contractPayload.Code);

        var historyResponse = await outsiderClient.GetAsync($"/api/contracts/{contractId}/history");
        Assert.Equal(HttpStatusCode.Forbidden, historyResponse.StatusCode);
        var historyPayload = await historyResponse.Content.ReadFromJsonAsync<ErrorCodeResponse>();
        Assert.NotNull(historyPayload);
        Assert.Equal("NOT_AUTHORIZED", historyPayload.Code);
    }

    private async Task<PreparedPartnership> PreparePartnership()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var clientLogin = $"klient_{suffix}";
        var contractorLogin = $"wykonawca_{suffix}";

        var adminToken = await LoginAsAdmin();
        using var adminClient = CreateAuthedClient(adminToken);

        var client = await CreateAccount(adminClient, "Client", "Klient ABC", clientLogin);
        var contractor = await CreateAccount(adminClient, "Contractor", "Wykonawca XYZ", contractorLogin);
        var partnershipId = await CreatePartnership(adminClient, client.AccountId, contractor.AccountId);

        var clientToken = await Login(clientLogin, client.GeneratedPassword);
        var contractorToken = await Login(contractorLogin, contractor.GeneratedPassword);

        return new PreparedPartnership(
            PartnershipId: partnershipId,
            ClientClient: CreateAuthedClient(clientToken),
            ContractorClient: CreateAuthedClient(contractorToken));
    }

    private static async Task<Guid> CreateDraftContract(HttpClient clientClient, Guid partnershipId)
    {
        var create = await clientClient.PostAsJsonAsync($"/api/client/partnerships/{partnershipId}/contracts/demolition", new
        {
            templateDayOfWeek = 1,
            arrivalFrom = "07:00",
            arrivalTo = "08:00",
            leadTimeDays = 7,
        });
        Assert.Equal(HttpStatusCode.OK, create.StatusCode);

        var created = await create.Content.ReadFromJsonAsync<CreateContractResponse>();
        Assert.NotNull(created);
        return created.ContractId;
    }

    private async Task<HttpClient> LoginAsAdmin() => await Login("admin", "admin");

    private async Task<HttpClient> Login(string login, string password)
    {
        var session = await _fixture.Factory.LoginAsCookieSession(login, password);
        return session.Client;
    }

    private static HttpClient CreateAuthedClient(HttpClient client) => client;

    private static async Task<CreateAccountResponse> CreateAccount(HttpClient adminClient, string role, string companyName, string login)
    {
        var createResponse = await adminClient.PostAsJsonAsync("/api/admin/accounts", new { role, companyName, login });
        createResponse.EnsureSuccessStatusCode();

        var created = await createResponse.Content.ReadFromJsonAsync<CreateAccountResponse>();
        Assert.NotNull(created);
        return created;
    }

    private static async Task<Guid> CreatePartnership(HttpClient adminClient, Guid clientAccountId, Guid contractorAccountId)
    {
        var response = await adminClient.PostAsJsonAsync("/api/admin/partnerships", new { clientAccountId, contractorAccountId });
        response.EnsureSuccessStatusCode();

        var payload = await response.Content.ReadFromJsonAsync<CreatePartnershipResponse>();
        Assert.NotNull(payload);
        Assert.NotEqual(Guid.Empty, payload.PartnershipId);
        return payload.PartnershipId;
    }

    private sealed record PreparedPartnership(Guid PartnershipId, HttpClient ClientClient, HttpClient ContractorClient);

    private sealed record CreateAccountResponse(Guid AccountId, string GeneratedPassword);
    private sealed record CreatePartnershipResponse(Guid PartnershipId);
    private sealed record CreateContractResponse(Guid ContractId, string Status, string PendingAcceptanceByRole);
    private sealed record ErrorCodeResponse(string Code);
    private sealed record ApiErrorResponse(string Code, string Message, List<ApiFieldError> FieldErrors);
    private sealed record ApiFieldError(string Field, string Message);

    private sealed record ContractDetailsResponse(
        string Status,
        int TemplateDayOfWeek,
        string ArrivalFrom,
        string ArrivalTo,
        int LeadTimeDays,
        string PendingAcceptanceByRole,
        string? DraftOwnerRole,
        bool HasDraft,
        int? DraftTemplateDayOfWeek,
        string? DraftArrivalFrom,
        string? DraftArrivalTo,
        int? DraftLeadTimeDays);

    private sealed record ContractHistoryEntryResponse(string EntryType, string ActorRole, string? Field, string? OldValue, string? NewValue);
    private sealed record DashboardEventResponse(string EventType, string PayloadJson);

    private sealed record ClientPartnershipResponse(
        Guid PartnershipId,
        bool OrderCreationAllowed,
        List<string> OrderCreationBlockReasons);
}
