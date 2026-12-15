namespace Remodul.Iam.Application.Ports;

public enum IamAccountKind
{
    Admin = 1,
    TenantOwner = 2,
    OrdersActor = 3,
}

public sealed record IamAccountContextReadModel(Guid AccountId, string Role, IamAccountKind AccountKind, bool IsActive);

public interface IIamAccountContextReadPort
{
    Task<IamAccountContextReadModel?> GetById(Guid accountId, CancellationToken cancellationToken);
}
