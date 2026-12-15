using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Api.Support;

internal static class PartnershipContractBlockerRules
{
    internal static (bool Allowed, List<string> Reasons) EvaluatePartnershipContractBlockers(bool isArchived, ContractStatus? contractStatus)
    {
        var reasons = new List<string>();

        if (isArchived)
            reasons.Add("partnerArchived");

        if (!contractStatus.HasValue)
            reasons.Add("contractMissing");
        else if (contractStatus is ContractStatus.Draft or ContractStatus.Waiting)
            reasons.Add("contractNegotiation");
        else if (contractStatus == ContractStatus.Closed)
            reasons.Add("contractClosed");

        return (reasons.Count == 0, reasons);
    }
}
