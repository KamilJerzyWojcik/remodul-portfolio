using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;

// Two-step validation gate for the modernization-protocol PDF:
//   1. Only the Koordynator role may trigger generation.
//   2. The foreman's "after" (PO) stage must already be approved by the
//      partner (history event AfterPartnerDecided with decision=approved).
//      The handler resolves this flag from the foreman history store and
//      passes it in.
public static class GenerateModernizationProtocolPdfUseCase
{
    public static ModernizationProtocolPdfDecision Validate(ModernizationProtocolPdfGenerationInput input)
    {
        if (input.ActorRole != OrdersRole.Koordynator)
            return ModernizationProtocolPdfDecision.PermissionDenied;

        if (input.ModernizationProtocolApproved)
            return ModernizationProtocolPdfDecision.AlreadyApproved;

        if (!input.ForemanAfterApproved)
            return ModernizationProtocolPdfDecision.ForemanAfterNotApproved;

        if (!input.WorkDocumentationReady)
            return ModernizationProtocolPdfDecision.WorkDocumentationNotReady;

        return ModernizationProtocolPdfDecision.Allowed;
    }
}

public sealed record ModernizationProtocolPdfGenerationInput(
    OrdersRole ActorRole,
    bool ForemanAfterApproved,
    bool WorkDocumentationReady,
    bool ModernizationProtocolApproved);

public enum ModernizationProtocolPdfDecision
{
    Allowed,
    PermissionDenied,
    ForemanAfterNotApproved,
    WorkDocumentationNotReady,
    AlreadyApproved,
}
