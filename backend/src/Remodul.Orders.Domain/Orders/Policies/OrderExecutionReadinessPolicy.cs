using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.Orders.Policies;

public sealed record OrderExecutionReadiness(
    bool SpecialistDataCollectionComplete,
    bool CoordinatorDataCollectionComplete,
    bool WorkDocumentationUploaded,
    bool ModernizationProtocolApproved);

public static class OrderExecutionReadinessPolicy
{
    public static OrderDomainValidationResult Validate(
        OrderTransitionAction action,
        OrderFormStage currentFormStage,
        OrderExecutionReadiness readiness)
    {
        switch (action)
        {
            case OrderTransitionAction.CompleteTechnicalDataBefore72h:
                if (currentFormStage != OrderFormStage.ZbieranieInformacji)
                    return OrderDomainValidationResult.Failure(OrderDomainValidationError.Conflict("VALIDATION_TRANSITION_NOT_ALLOWED"));
                return OrderDomainValidationResult.Success();

            case OrderTransitionAction.StartExecution:
                if (!readiness.SpecialistDataCollectionComplete || !readiness.CoordinatorDataCollectionComplete)
                    return OrderDomainValidationResult.Failure(OrderDomainValidationError.Conflict("VALIDATION_TRANSITION_NOT_ALLOWED"));
                return OrderDomainValidationResult.Success();

            case OrderTransitionAction.MarkExecutionDone:
                if (readiness.WorkDocumentationUploaded && readiness.ModernizationProtocolApproved)
                    return OrderDomainValidationResult.Success();

                var executionDoneErrors = new List<OrderDomainFieldError>();
                if (!readiness.WorkDocumentationUploaded)
                    executionDoneErrors.Add(new OrderDomainFieldError("workDocumentationPdf", "Required."));
                if (!readiness.ModernizationProtocolApproved)
                    executionDoneErrors.Add(new OrderDomainFieldError("modernizationProtocolReviewStatus", "Approved modernization protocol is required."));

                return OrderDomainValidationResult.Failure(
                    new OrderDomainValidationError("VALIDATION_REQUIRED_FIELD", executionDoneErrors));

            case OrderTransitionAction.MarkInvoiceIssued:
                // Slice 4 cutover: the modernization protocol approval is
                // the new partner-side signal that the order can be
                // invoiced. The signed work documentation no longer gates.
                if (readiness.WorkDocumentationUploaded && readiness.ModernizationProtocolApproved)
                    return OrderDomainValidationResult.Success();

                var errors = new List<OrderDomainFieldError>();
                if (!readiness.WorkDocumentationUploaded)
                    errors.Add(new OrderDomainFieldError("workDocumentationPdf", "Required."));
                if (!readiness.ModernizationProtocolApproved)
                    errors.Add(new OrderDomainFieldError("modernizationProtocolReviewStatus", "Approved modernization protocol is required."));

                return OrderDomainValidationResult.Failure(
                    new OrderDomainValidationError("VALIDATION_REQUIRED_FIELD", errors));

            default:
                return OrderDomainValidationResult.Success();
        }
    }
}
