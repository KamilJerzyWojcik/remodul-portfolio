namespace Remodul.Directories.Domain;

public sealed class Foreman
{
    public Foreman(Guid id, Guid contractorAccountId, string firstName, string lastName, string phone)
    {
        if (id == Guid.Empty) throw new ArgumentException("Foreman id must not be empty.", nameof(id));
        if (contractorAccountId == Guid.Empty) throw new ArgumentException("ContractorAccountId must not be empty.", nameof(contractorAccountId));
        if (string.IsNullOrWhiteSpace(firstName)) throw new ArgumentException("First name is required.", nameof(firstName));
        if (string.IsNullOrWhiteSpace(lastName)) throw new ArgumentException("Last name is required.", nameof(lastName));
        if (string.IsNullOrWhiteSpace(phone)) throw new ArgumentException("Phone is required.", nameof(phone));

        Id = id;
        ContractorAccountId = contractorAccountId;
        FirstName = firstName.Trim();
        LastName = lastName.Trim();
        Phone = phone.Trim();
    }

    public Guid Id { get; }
    public Guid ContractorAccountId { get; }
    public string FirstName { get; }
    public string LastName { get; }
    public string Phone { get; }
    public string FullName => $"{FirstName} {LastName}";
}

