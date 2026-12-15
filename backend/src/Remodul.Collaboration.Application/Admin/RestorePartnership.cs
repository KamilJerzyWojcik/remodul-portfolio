using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.Application.Admin;

public sealed record RestorePartnershipCommand(Guid PartnershipId);

public abstract record RestorePartnershipResult
{
    private RestorePartnershipResult() { }

    public sealed record Success : RestorePartnershipResult;
    public sealed record PartnershipNotFound : RestorePartnershipResult;
}

public sealed class RestorePartnership(IPartnershipRepository partnerships)
{
    private readonly IPartnershipRepository _partnerships = partnerships;

    public async Task<RestorePartnershipResult> Handle(RestorePartnershipCommand command, CancellationToken cancellationToken)
    {
        var partnership = await _partnerships.GetById(command.PartnershipId, cancellationToken);
        if (partnership is null)
            return new RestorePartnershipResult.PartnershipNotFound();

        partnership.Restore();
        await _partnerships.Update(partnership, cancellationToken);

        return new RestorePartnershipResult.Success();
    }
}

