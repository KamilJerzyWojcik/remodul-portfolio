using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Api;
using Remodul.Orders.Api.Contracts.OrdersV2;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2")]
public sealed partial class OrdersV2ForemanWorkflowController(
    ISender sender,
    OrdersActorContextResolver actorContextResolver) : ControllerBase
{
    [HttpGet("orders/{orderId:guid}/foreman-workflow")]
    public async Task<IResult> GetForemanWorkflow(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new GetForemanWorkflowQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/foreman-workflow/status")]
    public async Task<IResult> GetForemanWorkflowStatus(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new GetForemanWorkflowStatusQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/before/submit")]
    public async Task<IResult> SubmitForemanBeforeWorkflow(
        Guid orderId,
        SubmitForemanBeforeWorkflowRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanSubmitRequest(request.ActiveClientMediaIds, request.MutationId);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new SubmitForemanBeforeWorkflowCommand(
                orderId,
                TrimValues(request.ActiveClientMediaIds),
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/before/start")]
    public async Task<IResult> StartForemanBeforeWorkflow(
        Guid orderId,
        StartForemanBeforeWorkflowRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateOptionalMutationId(request.MutationId);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new StartForemanBeforeWorkflowCommand(orderId, NormalizeOptional(request.MutationId), actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/after/submit")]
    public async Task<IResult> SubmitForemanAfterWorkflow(
        Guid orderId,
        SubmitForemanAfterWorkflowRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanSubmitRequest(request.ActiveClientMediaIds, request.MutationId);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new SubmitForemanAfterWorkflowCommand(
                orderId,
                TrimValues(request.ActiveClientMediaIds),
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/finalize")]
    public async Task<IResult> FinalizeForemanAfterWorkflow(
        Guid orderId,
        FinalizeForemanAfterWorkflowRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateOptionalMutationId(request.MutationId);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new FinalizeForemanAfterWorkflowCommand(orderId, NormalizeOptional(request.MutationId), actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/during/complete")]
    public async Task<IResult> CompleteForemanDuringWorkflow(
        Guid orderId,
        CompleteForemanDuringWorkflowRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanDuringCompleteRequest(request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new CompleteForemanDuringWorkflowCommand(
                orderId,
                MapDuringObjects(request.Objects),
                request.CroGas is null
                    ? null
                    : new ForemanCroGasSnapshotDto(
                        request.CroGas.Mode.Trim(),
                        NormalizeOptional(request.CroGas.QuantityKg),
                        OrdersV2TransportValidators.MapCroGasPhotoSnapshot(request.CroGas.Nameplate),
                        OrdersV2TransportValidators.MapCroGasPhotoSnapshot(request.CroGas.ScaleWithCylinder)),
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/during/cro")]
    public async Task<IResult> SaveForemanDuringCroGas(
        Guid orderId,
        SaveForemanDuringCroGasRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanDuringCroGasRequest(request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new SaveForemanDuringCroGasCommand(
                orderId,
                new ForemanCroGasSnapshotDto(
                    request.Mode.Trim(),
                    NormalizeOptional(request.QuantityKg),
                    OrdersV2TransportValidators.MapCroGasPhotoSnapshot(request.Nameplate),
                    OrdersV2TransportValidators.MapCroGasPhotoSnapshot(request.ScaleWithCylinder)),
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/during/cro/clear")]
    public async Task<IResult> ClearForemanDuringCroGas(
        Guid orderId,
        ClearForemanDuringCroGasRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateClearForemanDuringCroGasRequest(request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new ClearForemanDuringCroGasCommand(orderId, NormalizeOptional(request.MutationId), actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/notes")]
    public async Task<IResult> AddForemanAdditionalNote(
        Guid orderId,
        AddForemanAdditionalNoteRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanAdditionalNoteRequest(request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new AddForemanAdditionalNoteCommand(
                orderId,
                request.Body.Trim(),
                request.MutationId.Trim(),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/after/decision")]
    public async Task<IResult> DecideForemanAfterPartner(
        Guid orderId,
        DecideForemanAfterPartnerRequest request,
        CancellationToken ct)
        => await DecideForemanPartner(orderId, request.Decision, request.Note, request.MutationId, isAfter: true, ct);

    [HttpPost("orders/{orderId:guid}/foreman-workflow/before/decision")]
    public async Task<IResult> DecideForemanBeforePartner(
        Guid orderId,
        DecideForemanBeforePartnerRequest request,
        CancellationToken ct)
        => await DecideForemanPartner(orderId, request.Decision, request.Note, request.MutationId, isAfter: false, ct);

    [HttpPost("orders/{orderId:guid}/foreman-workflow/issues/towar")]
    public async Task<IResult> ReportForemanTowarIssue(
        Guid orderId,
        ReportForemanTowarIssueRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanIssueRequest(request.Note, request.MutationId);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new ReportForemanTowarIssueCommand(
                orderId,
                request.PhotosCount,
                NormalizeOptional(request.Note),
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/issues/scope")]
    public async Task<IResult> ReportForemanScopeIssue(
        Guid orderId,
        ReportForemanScopeIssueRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanIssueRequest(request.Note, request.MutationId);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new ReportForemanScopeIssueCommand(
                orderId,
                request.ScopeType,
                request.PhotosCount,
                NormalizeOptional(request.Note),
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/issues/scope/{requestId}/decision")]
    public async Task<IResult> DecideForemanScopeIssue(
        Guid orderId,
        string requestId,
        DecideForemanScopeIssueRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanScopeDecisionRequest(requestId, request.Note, request.MutationId);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new DecideForemanScopeIssueCommand(
                orderId,
                requestId.Trim(),
                request.Decision,
                NormalizeOptional(request.Note),
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/during/objects")]
    public async Task<IResult> UpsertForemanDuringObject(
        Guid orderId,
        UpsertForemanDuringObjectRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanDuringObjectRequest(request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new UpsertForemanDuringObjectCommand(
                orderId,
                request.ObjectId.Trim(),
                request.Name.Trim(),
                request.IsClientWarehouse,
                request.IsMissingOnStore,
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/during/objects/{objectId}/cancel")]
    public async Task<IResult> CancelForemanDuringObject(
        Guid orderId,
        string objectId,
        CancelForemanDuringObjectRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanDuringObjectCancellationRequest(objectId, request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new CancelForemanDuringObjectCommand(
                orderId,
                objectId,
                request.Reason,
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-workflow/during/objects/{objectId}/restore")]
    public async Task<IResult> RestoreForemanDuringObject(
        Guid orderId,
        string objectId,
        RestoreForemanDuringObjectRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanDuringObjectRestoreRequest(objectId, request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new RestoreForemanDuringObjectCommand(
                orderId,
                objectId,
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("orders/{orderId:guid}/foreman-workflow/during/objects/{objectId}/shots/{shotKey}")]
    public async Task<IResult> UpsertForemanDuringShot(
        Guid orderId,
        string objectId,
        string shotKey,
        UpsertForemanDuringShotRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanDuringShotRequest(objectId, shotKey, request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new UpsertForemanDuringShotCommand(
                orderId,
                objectId.Trim(),
                shotKey.Trim(),
                NormalizeOptional(request.ClientPhotoId),
                NormalizeOptional(request.MediaId),
                NormalizeOptional(request.MutationId),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    private async Task<IResult> DecideForemanPartner(
        Guid orderId,
        string decision,
        string? note,
        string? mutationId,
        bool isAfter,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanDecisionRequest(decision, note, mutationId);
        if (validationError is not null)
            return validationError;

        var normalizedNote = NormalizeOptional(note);
        var normalizedMutationId = NormalizeOptional(mutationId);
        var result = isAfter
            ? await sender.Send(new DecideForemanAfterPartnerCommand(orderId, decision, normalizedNote, normalizedMutationId, actor), ct)
            : await sender.Send(new DecideForemanBeforePartnerCommand(orderId, decision, normalizedNote, normalizedMutationId, actor), ct);

        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    private static List<ForemanDuringObjectSnapshotDto> MapDuringObjects(List<ForemanDuringObjectSnapshotRequest>? objects)
        => (objects ?? [])
            .Where(item => !string.IsNullOrWhiteSpace(item.ObjectId))
            .Select(
                item => new ForemanDuringObjectSnapshotDto(
                    item.ObjectId.Trim(),
                    MapShot(item.Front),
                    MapShot(item.Left),
                    MapShot(item.Right),
                    MapShot(item.Back),
                    (item.ExtraPhotos ?? []).Select(MapExtraPhoto).ToList(),
                    item.IsMissingOnStore,
                    string.IsNullOrWhiteSpace(item.CompletionMode) ? "photos" : item.CompletionMode.Trim(),
                    NormalizeOptional(item.CancellationReason)))
            .ToList();

    private static ForemanDuringShotSnapshotDto MapShot(ForemanDuringShotSnapshotRequest shot)
        => new(NormalizeOptional(shot.ClientPhotoId), NormalizeOptional(shot.MediaId));

    private static ForemanDuringExtraPhotoSnapshotDto MapExtraPhoto(ForemanDuringExtraPhotoSnapshotRequest extra)
        => new(NormalizeOptional(extra.ClientPhotoId), NormalizeOptional(extra.MediaId));

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static List<string> TrimValues(List<string>? values)
        => (values ?? [])
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Select(id => id.Trim())
            .ToList();
}
