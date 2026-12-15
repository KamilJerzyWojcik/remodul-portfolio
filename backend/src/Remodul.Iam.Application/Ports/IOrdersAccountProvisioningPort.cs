namespace Remodul.Iam.Application.Ports;

public enum OrdersProvisioningAccountRole
{
    Client = 1,
    Contractor = 2,
}

public sealed record ProvisionOrdersAccountCommand(
    OrdersProvisioningAccountRole Role,
    string CompanyName,
    string Login,
    string? Password);

public sealed record ProvisionedOrdersAccount(
    Guid AccountId,
    string Login,
    string PasswordHash,
    string GeneratedPassword);

public abstract record ProvisionOrdersAccountResult
{
    private ProvisionOrdersAccountResult() { }

    public sealed record Success(ProvisionedOrdersAccount Account) : ProvisionOrdersAccountResult;
    public sealed record InvalidRequest : ProvisionOrdersAccountResult;
    public sealed record LoginAlreadyExists : ProvisionOrdersAccountResult;
}

public interface IOrdersAccountProvisioningPort
{
    Task<ProvisionOrdersAccountResult> Provision(ProvisionOrdersAccountCommand command, CancellationToken cancellationToken);
}
