using Remodul.Directories.Application.Ports;
using Remodul.Directories.Domain;

namespace Remodul.Directories.Application.Contractor;

public sealed record CreateForemanCommand(Guid ContractorAccountId, string FirstName, string LastName, string Phone);

public abstract record CreateForemanResult
{
    private CreateForemanResult() { }

    public sealed record Success(CreateForemanResponse Response) : CreateForemanResult;
    public sealed record InvalidRequest : CreateForemanResult;
}

public sealed record CreateForemanResponse(Guid ForemanId);

public sealed class CreateForeman(IForemanRepository foremen)
{
    private readonly IForemanRepository _foremen = foremen;

    public async Task<CreateForemanResult> Handle(CreateForemanCommand command, CancellationToken cancellationToken)
    {
        if (command.ContractorAccountId == Guid.Empty)
            return new CreateForemanResult.InvalidRequest();

        Foreman foreman;
        try
        {
            foreman = new Foreman(
                id: Guid.NewGuid(),
                contractorAccountId: command.ContractorAccountId,
                firstName: command.FirstName,
                lastName: command.LastName,
                phone: command.Phone);
        }
        catch
        {
            return new CreateForemanResult.InvalidRequest();
        }

        await _foremen.Add(foreman, cancellationToken);
        return new CreateForemanResult.Success(new CreateForemanResponse(foreman.Id));
    }
}

