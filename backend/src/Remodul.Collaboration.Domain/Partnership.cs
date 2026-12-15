namespace Remodul.Collaboration.Domain;

public sealed class Partnership
{
    public Partnership(Guid id, Guid clientAccountId, Guid contractorAccountId, bool isArchived)
    {
        if (id == Guid.Empty) throw new ArgumentException("Partnership id must not be empty.", nameof(id));
        if (clientAccountId == Guid.Empty) throw new ArgumentException("ClientAccountId must not be empty.", nameof(clientAccountId));
        if (contractorAccountId == Guid.Empty) throw new ArgumentException("ContractorAccountId must not be empty.", nameof(contractorAccountId));
        if (clientAccountId == contractorAccountId) throw new ArgumentException("Client and contractor must be different accounts.");

        Id = id;
        ClientAccountId = clientAccountId;
        ContractorAccountId = contractorAccountId;
        IsArchived = isArchived;
    }

    public Guid Id { get; }
    public Guid ClientAccountId { get; }
    public Guid ContractorAccountId { get; }
    public bool IsArchived { get; private set; }

    public void Archive()
    {
        IsArchived = true;
    }

    public void Restore()
    {
        IsArchived = false;
    }
}

