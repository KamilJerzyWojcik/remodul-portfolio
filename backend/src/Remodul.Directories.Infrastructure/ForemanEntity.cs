namespace Remodul.Directories.Infrastructure;

public sealed class ForemanEntity
{
    public Guid Id { get; set; }
    public Guid ContractorAccountId { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
}

