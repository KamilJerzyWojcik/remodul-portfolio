using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class PartnerOrderViewProjectionBuilder(
    DbContext db,
    OrderStateProjectionBuilder stateProjectionBuilder,
    PartnerForemanContactProjectionBuilder foremanContactBuilder,
    PartnerOrderViewPhotoProjectionBuilder photoProjectionBuilder,
    ModernizationProtocolStateReader modernizationProtocolStateReader)
{
    private readonly DbContext _db = db;
    private readonly OrderStateProjectionBuilder _stateProjectionBuilder = stateProjectionBuilder;
    private readonly PartnerForemanContactProjectionBuilder _foremanContactBuilder = foremanContactBuilder;
    private readonly PartnerOrderViewPhotoProjectionBuilder _photoProjectionBuilder = photoProjectionBuilder;
    private readonly ModernizationProtocolStateReader _modernizationProtocolStateReader = modernizationProtocolStateReader;

    public async Task<PartnerOrderViewResponse> Build(
        OrderV2OrderEntity order,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var state = await _stateProjectionBuilder.Build(
            order,
            actor.Role,
            includePartnerEmail: false,
            ct);
        var workflowStateEntity = await OrderForemanWorkflowStateStore.GetOrCreate(_db, order, ct);
        var workflowState = OrderForemanWorkflowStateStore.ToState(workflowStateEntity);
        var foremanContact = await _foremanContactBuilder.Build(order, state, ct);
        var beforeAttempts = await _photoProjectionBuilder.BuildBeforeAttempts(order.Id, ct);
        var afterAttempts = await _photoProjectionBuilder.BuildAfterAttempts(order.Id, ct);
        var beforePhotos = beforeAttempts.FirstOrDefault()?.Photos
            ?? await _photoProjectionBuilder.LoadBeforePhotos(order.Id, ct);
        var afterPhotos = afterAttempts.FirstOrDefault()?.Photos
            ?? await _photoProjectionBuilder.LoadAfterPhotos(order.Id, ct);
        var protocolState = await _modernizationProtocolStateReader.Read(order.Id, ct);

        return new PartnerOrderViewResponse(
            OrderId: state.OrderId,
            OrderNumber: state.OrderNumber,
            ExecutionDate: state.ExecutionDate,
            Location: state.Location,
            BusinessStatus: state.BusinessStatus,
            ForemanWorkflowStatus: state.ForemanWorkflowStatus,
            ForemanContact: foremanContact,
            BeforePartnerConfirmation: BuildBeforeConfirmation(workflowState, beforeAttempts.FirstOrDefault()?.DecisionNote),
            AfterPartnerConfirmation: BuildAfterConfirmation(workflowState, afterAttempts, afterAttempts.FirstOrDefault()?.DecisionNote),
            WorkDocumentation: PartnerOrderViewWorkDocumentationProjectionBuilder.BuildWorkDocumentation(order.Id, state),
            ModernizationProtocol: BuildModernizationProtocol(protocolState),
            BeforePhotos: beforePhotos,
            AfterPhotos: afterPhotos,
            BeforeAttempts: beforeAttempts,
            AfterAttempts: afterAttempts,
            AvailableActions: OrderForemanWorkflowProgressPolicy.BuildPartnerDetailActions(
                workflowState,
                order.BusinessStatus,
                actor.Role));
    }

    private static PartnerModernizationProtocolResponse BuildModernizationProtocol(ModernizationProtocolStateSnapshot snapshot)
    {
        var state = snapshot switch
        {
            { IsApproved: true } => "approved",
            { HasSignedSubmission: true, IsRevisionRequested: true } => "revision-requested",
            { HasSignedSubmission: true, IsPending: true } => "signed-pending-review",
            { IsGenerated: true } => "awaiting-signature",
            _ => "not-generated",
        };

        var canUploadSigned = string.Equals(state, "awaiting-signature", StringComparison.Ordinal)
            || string.Equals(state, "revision-requested", StringComparison.Ordinal);

        return new PartnerModernizationProtocolResponse(
            State: state,
            CanUploadSigned: canUploadSigned,
            CanDownloadGenerated: snapshot.IsGenerated,
            GeneratedAtUtc: snapshot.GeneratedAtUtc,
            SignedFileName: snapshot.SignedFileName,
            SignedPackageKind: snapshot.SignedPackageKind,
            SignedFilesCount: snapshot.SignedFilesCount,
            SignedSubmittedAtUtc: snapshot.SignedSubmittedAtUtc,
            ApprovedAtUtc: snapshot.SignedApprovedAtUtc,
            LastUpdatedAtUtc: snapshot.SignedApprovedAtUtc
                ?? snapshot.RevisionRequestedAtUtc
                ?? snapshot.SignedSubmittedAtUtc
                ?? snapshot.GeneratedAtUtc,
            CoordinatorComment: snapshot.CoordinatorComment,
            RevisionRequestedAtUtc: snapshot.RevisionRequestedAtUtc);
    }

    private static PartnerBeforeConfirmationResponse BuildBeforeConfirmation(
        OrderForemanWorkflowState workflowState,
        string? latestDecisionNote)
    {
        var status = workflowState.BeforeApprovalState switch
        {
            ForemanApprovalState.Pending => "pending",
            ForemanApprovalState.Approved => "confirmed",
            ForemanApprovalState.Rejected => "rejected",
            _ => "not_sent",
        };

        return new PartnerBeforeConfirmationResponse(
            Status: status,
            SentAt: workflowState.BeforeSubmittedAt?.ToString("O"),
            ConfirmedAt: workflowState.BeforeApprovedAt?.ToString("O"),
            ApprovedByRole: workflowState.BeforeApprovedByRole.HasValue
                ? OrdersRoleMapper.ToWire(workflowState.BeforeApprovedByRole.Value)
                : null,
            Note: latestDecisionNote);
    }

    private static PartnerAfterConfirmationResponse BuildAfterConfirmation(
        OrderForemanWorkflowState workflowState,
        IReadOnlyList<PartnerAfterAttemptResponse> afterAttempts,
        string? latestDecisionNote)
    {
        var latestAttempt = afterAttempts.FirstOrDefault();
        var status = latestAttempt?.Status switch
        {
            "pending" when workflowState.AfterStatus == ForemanWorkflowStepStatus.Submitted => "pending",
            "approved" when workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed => "confirmed",
            "rejected" => "rejected",
            _ when workflowState.AfterStatus == ForemanWorkflowStepStatus.Submitted => "pending",
            _ when workflowState.AfterStatus == ForemanWorkflowStepStatus.Confirmed => "confirmed",
            _ => "not_sent",
        };

        return new PartnerAfterConfirmationResponse(
            Status: status,
            SentAt: latestAttempt?.SubmittedAt,
            ConfirmedAt: latestAttempt?.DecidedAt,
            ApprovedByRole: string.Equals(status, "confirmed", StringComparison.Ordinal)
                ? latestAttempt?.DecidedByRole
                : null,
            Note: latestDecisionNote);
    }
}
