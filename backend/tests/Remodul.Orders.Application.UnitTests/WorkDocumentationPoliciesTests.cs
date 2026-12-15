using Remodul.Orders.Application.UseCases.WorkDocumentation;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class WorkDocumentationPoliciesTests
{
    [Fact]
    public void Generate_pdf_rejects_non_coordinator_actor()
    {
        var decision = GenerateWorkDocumentationPdfUseCase.Validate(new WorkDocumentationGenerationInput(
            Role: OrdersRole.Partner,
            IsSealed: false,
            CroGasRequiresCoordinatorCompletion: false));

        Assert.False(decision.Allowed);
        Assert.Equal("PERMISSION_DENIED", decision.Code);
    }

    [Fact]
    public void Generate_pdf_requires_completed_cro_gas()
    {
        var decision = GenerateWorkDocumentationPdfUseCase.Validate(new WorkDocumentationGenerationInput(
            Role: OrdersRole.Koordynator,
            IsSealed: false,
            CroGasRequiresCoordinatorCompletion: true));

        Assert.False(decision.Allowed);
        Assert.Equal("VALIDATION_WORK_DOCUMENTATION_CRO_GAS_REQUIRED", decision.Code);
        Assert.Equal("croGas", decision.Field);
    }

    [Fact]
    public void Approval_requires_current_non_draft_pdf_and_completed_cro_gas()
    {
        var decision = WorkDocumentationApprovalPolicy.Validate(new WorkDocumentationApprovalInput(
            Role: OrdersRole.Koordynator,
            IsSealed: false,
            HasGeneratedPdf: true,
            GeneratedPdfIsCurrent: true,
            GeneratedPdfIsDraft: false,
            CroGasRequiresCoordinatorCompletion: true));

        Assert.False(decision.Allowed);
        Assert.Equal("VALIDATION_WORK_DOCUMENTATION_CRO_GAS_REQUIRED", decision.Code);
        Assert.Equal("croGas", decision.Field);
    }
}
