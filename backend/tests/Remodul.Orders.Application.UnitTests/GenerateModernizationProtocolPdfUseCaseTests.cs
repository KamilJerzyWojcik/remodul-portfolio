using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class GenerateModernizationProtocolPdfUseCaseTests
{
    [Fact]
    public void Generate_rejects_non_coordinator_actor()
    {
        var decision = GenerateModernizationProtocolPdfUseCase.Validate(
            new ModernizationProtocolPdfGenerationInput(
                ActorRole: OrdersRole.Pracownik,
                ForemanAfterApproved: true,
                WorkDocumentationReady: true,
                ModernizationProtocolApproved: false));

        Assert.Equal(ModernizationProtocolPdfDecision.PermissionDenied, decision);
    }

    [Fact]
    public void Generate_blocks_coordinator_until_foreman_after_is_approved()
    {
        var decision = GenerateModernizationProtocolPdfUseCase.Validate(
            new ModernizationProtocolPdfGenerationInput(
                ActorRole: OrdersRole.Koordynator,
                ForemanAfterApproved: false,
                WorkDocumentationReady: true,
                ModernizationProtocolApproved: false));

        Assert.Equal(ModernizationProtocolPdfDecision.ForemanAfterNotApproved, decision);
    }

    [Fact]
    public void Generate_allows_coordinator_when_foreman_after_is_approved()
    {
        var decision = GenerateModernizationProtocolPdfUseCase.Validate(
            new ModernizationProtocolPdfGenerationInput(
                ActorRole: OrdersRole.Koordynator,
                ForemanAfterApproved: true,
                WorkDocumentationReady: true,
                ModernizationProtocolApproved: false));

        Assert.Equal(ModernizationProtocolPdfDecision.Allowed, decision);
    }

    [Fact]
    public void Generate_checks_role_before_foreman_state()
    {
        var decision = GenerateModernizationProtocolPdfUseCase.Validate(
            new ModernizationProtocolPdfGenerationInput(
                ActorRole: OrdersRole.Partner,
                ForemanAfterApproved: false,
                WorkDocumentationReady: false,
                ModernizationProtocolApproved: true));

        Assert.Equal(ModernizationProtocolPdfDecision.PermissionDenied, decision);
    }

    [Fact]
    public void Generate_blocks_coordinator_until_work_documentation_is_ready()
    {
        var decision = GenerateModernizationProtocolPdfUseCase.Validate(
            new ModernizationProtocolPdfGenerationInput(
                ActorRole: OrdersRole.Koordynator,
                ForemanAfterApproved: true,
                WorkDocumentationReady: false,
                ModernizationProtocolApproved: false));

        Assert.Equal(ModernizationProtocolPdfDecision.WorkDocumentationNotReady, decision);
    }

    [Fact]
    public void Generate_blocks_coordinator_when_protocol_is_already_approved()
    {
        var decision = GenerateModernizationProtocolPdfUseCase.Validate(
            new ModernizationProtocolPdfGenerationInput(
                ActorRole: OrdersRole.Koordynator,
                ForemanAfterApproved: true,
                WorkDocumentationReady: true,
                ModernizationProtocolApproved: true));

        Assert.Equal(ModernizationProtocolPdfDecision.AlreadyApproved, decision);
    }
}
