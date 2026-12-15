using Remodul.Collaboration.Domain;
using Remodul.Collaboration.Api.Support;

namespace Remodul.Api.UnitTests;

public sealed class PartnershipContractBlockerRulesTests
{
    [Fact]
    public void Missing_contract_blocks_order_creation()
    {
        var (allowed, reasons) = PartnershipContractBlockerRules.EvaluatePartnershipContractBlockers(isArchived: false, contractStatus: null);

        Assert.False(allowed);
        Assert.Equal(["contractMissing"], reasons);
    }

    [Theory]
    [InlineData(ContractStatus.Draft)]
    [InlineData(ContractStatus.Waiting)]
    public void Negotiation_status_blocks_order_creation(ContractStatus status)
    {
        var (allowed, reasons) = PartnershipContractBlockerRules.EvaluatePartnershipContractBlockers(isArchived: false, status);

        Assert.False(allowed);
        Assert.Equal(["contractNegotiation"], reasons);
    }

    [Fact]
    public void Closed_contract_blocks_order_creation()
    {
        var (allowed, reasons) = PartnershipContractBlockerRules.EvaluatePartnershipContractBlockers(isArchived: false, ContractStatus.Closed);

        Assert.False(allowed);
        Assert.Equal(["contractClosed"], reasons);
    }

    [Fact]
    public void Active_status_allows_order_creation()
    {
        var (allowed, reasons) = PartnershipContractBlockerRules.EvaluatePartnershipContractBlockers(isArchived: false, ContractStatus.Active);

        Assert.True(allowed);
        Assert.Empty(reasons);
    }

    [Fact]
    public void Archived_partnership_adds_partner_archived_reason()
    {
        var (allowed, reasons) = PartnershipContractBlockerRules.EvaluatePartnershipContractBlockers(isArchived: true, contractStatus: null);

        Assert.False(allowed);
        Assert.Contains("partnerArchived", reasons);
        Assert.Contains("contractMissing", reasons);
    }
}
