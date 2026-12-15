using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;
using Remodul.Iam.Application.Ports;

namespace Remodul.Collaboration.Application.Admin;

public sealed record CreatePartnershipCommand(Guid ClientAccountId, Guid ContractorAccountId);

public abstract record CreatePartnershipResult
{
    private CreatePartnershipResult() { }

    public sealed record Success(CreatePartnershipResponse Response) : CreatePartnershipResult;
    public sealed record PairAlreadyExists : CreatePartnershipResult;
    public sealed record InvalidRequest : CreatePartnershipResult;
    public sealed record InvalidRolePair : CreatePartnershipResult;
}

public sealed record CreatePartnershipResponse(Guid PartnershipId);

public sealed class CreatePartnership(
    IPartnershipRepository partnerships,
    IIamAccountContextReadPort accounts)
{
    private readonly IPartnershipRepository _partnerships = partnerships;
    private readonly IIamAccountContextReadPort _accounts = accounts;

    public async Task<CreatePartnershipResult> Handle(CreatePartnershipCommand command, CancellationToken cancellationToken)
    {
        if (command.ClientAccountId == Guid.Empty || command.ContractorAccountId == Guid.Empty)
            return new CreatePartnershipResult.InvalidRequest();

        if (command.ClientAccountId == command.ContractorAccountId)
            return new CreatePartnershipResult.InvalidRequest();

        var client = await _accounts.GetById(command.ClientAccountId, cancellationToken);
        var contractor = await _accounts.GetById(command.ContractorAccountId, cancellationToken);
        if (client is null
            || contractor is null
            || !client.IsActive
            || !contractor.IsActive
            || !string.Equals(client.Role, "Client", StringComparison.Ordinal)
            || !string.Equals(contractor.Role, "Contractor", StringComparison.Ordinal))
        {
            return new CreatePartnershipResult.InvalidRolePair();
        }

        var exists = await _partnerships.AnyByPair(command.ClientAccountId, command.ContractorAccountId, cancellationToken);
        if (exists)
            return new CreatePartnershipResult.PairAlreadyExists();

        var partnership = new Partnership(
            id: Guid.NewGuid(),
            clientAccountId: command.ClientAccountId,
            contractorAccountId: command.ContractorAccountId,
            isArchived: false);

        await _partnerships.Add(partnership, cancellationToken);

        return new CreatePartnershipResult.Success(new CreatePartnershipResponse(partnership.Id));
    }
}
