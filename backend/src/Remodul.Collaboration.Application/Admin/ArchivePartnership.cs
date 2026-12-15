using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.Application.Admin;

public sealed record ArchivePartnershipCommand(Guid PartnershipId);

public abstract record ArchivePartnershipResult
{
    private ArchivePartnershipResult() { }

    public sealed record Success : ArchivePartnershipResult;
    public sealed record PartnershipNotFound : ArchivePartnershipResult;
}

public sealed class ArchivePartnership(IPartnershipRepository partnerships)
{
    private readonly IPartnershipRepository _partnerships = partnerships;

    public async Task<ArchivePartnershipResult> Handle(ArchivePartnershipCommand command, CancellationToken cancellationToken)
    {
        var partnership = await _partnerships.GetById(command.PartnershipId, cancellationToken);
        if (partnership is null)
            return new ArchivePartnershipResult.PartnershipNotFound();

        partnership.Archive();
        await _partnerships.Update(partnership, cancellationToken);

        return new ArchivePartnershipResult.Success();
    }
}

