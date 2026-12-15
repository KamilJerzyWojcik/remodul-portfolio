namespace Remodul.Collaboration.Domain;

public sealed class DemolitionContract
{
    public const int DefaultCancellationFreeDays = 3;
    public const bool DefaultDeviationsRequireJustification = true;
    public const int MinimumLeadTimeDays = 7;

    public DemolitionContract(
        Guid id,
        Guid partnershipId,
        ContractStatus status,
        int templateDayOfWeek,
        TimeOnly arrivalFrom,
        TimeOnly arrivalTo,
        int leadTimeDays,
        int cancellationFreeDays,
        bool deviationsRequireJustification,
        PartyRole pendingAcceptanceByRole,
        PartyRole? draftOwnerRole = null,
        int? draftTemplateDayOfWeek = null,
        TimeOnly? draftArrivalFrom = null,
        TimeOnly? draftArrivalTo = null,
        int? draftLeadTimeDays = null)
    {
        if (id == Guid.Empty) throw new ArgumentException("Contract id must not be empty.", nameof(id));
        if (partnershipId == Guid.Empty) throw new ArgumentException("PartnershipId must not be empty.", nameof(partnershipId));
        if (templateDayOfWeek is < 1 or > 7) throw new ArgumentOutOfRangeException(nameof(templateDayOfWeek), "TemplateDayOfWeek must be between 1 and 7.");
        if (arrivalFrom >= arrivalTo) throw new ArgumentException("Arrival window must have arrivalFrom earlier than arrivalTo.");
        if (leadTimeDays < MinimumLeadTimeDays) throw new ArgumentOutOfRangeException(nameof(leadTimeDays), $"Lead time must be at least {MinimumLeadTimeDays} days.");
        if (cancellationFreeDays < 0) throw new ArgumentOutOfRangeException(nameof(cancellationFreeDays), "CancellationFreeDays must not be negative.");

        if (status == ContractStatus.Waiting && pendingAcceptanceByRole == PartyRole.None)
            throw new ArgumentException("PendingAcceptanceByRole must not be None in Waiting.", nameof(pendingAcceptanceByRole));

        if (status != ContractStatus.Waiting && pendingAcceptanceByRole != PartyRole.None)
            throw new ArgumentException("PendingAcceptanceByRole must be None unless contract is in Waiting.", nameof(pendingAcceptanceByRole));

        if (draftOwnerRole.HasValue)
        {
            if (draftOwnerRole.Value == PartyRole.None)
                throw new ArgumentException("DraftOwnerRole must not be None.", nameof(draftOwnerRole));
            ValidateTerms(
                templateDayOfWeek: draftTemplateDayOfWeek,
                arrivalFrom: draftArrivalFrom,
                arrivalTo: draftArrivalTo,
                leadTimeDays: draftLeadTimeDays,
                argumentNamePrefix: "draft");
        }
        else if (draftTemplateDayOfWeek.HasValue || draftArrivalFrom.HasValue || draftArrivalTo.HasValue || draftLeadTimeDays.HasValue)
        {
            throw new ArgumentException("Draft terms require DraftOwnerRole.", nameof(draftOwnerRole));
        }

        if (status == ContractStatus.Draft && !draftOwnerRole.HasValue)
            throw new ArgumentException("Draft status requires draft terms and owner.", nameof(status));

        Id = id;
        PartnershipId = partnershipId;
        Status = status;
        TemplateDayOfWeek = templateDayOfWeek;
        ArrivalFrom = arrivalFrom;
        ArrivalTo = arrivalTo;
        LeadTimeDays = leadTimeDays;
        CancellationFreeDays = cancellationFreeDays;
        DeviationsRequireJustification = deviationsRequireJustification;
        PendingAcceptanceByRole = pendingAcceptanceByRole;
        DraftOwnerRole = draftOwnerRole;
        DraftTemplateDayOfWeek = draftTemplateDayOfWeek;
        DraftArrivalFrom = draftArrivalFrom;
        DraftArrivalTo = draftArrivalTo;
        DraftLeadTimeDays = draftLeadTimeDays;
    }

    public Guid Id { get; }
    public Guid PartnershipId { get; }
    public ContractStatus Status { get; private set; }
    public int TemplateDayOfWeek { get; private set; }
    public TimeOnly ArrivalFrom { get; private set; }
    public TimeOnly ArrivalTo { get; private set; }
    public int LeadTimeDays { get; private set; }
    public int CancellationFreeDays { get; }
    public bool DeviationsRequireJustification { get; }
    public PartyRole PendingAcceptanceByRole { get; private set; }
    public PartyRole? DraftOwnerRole { get; private set; }
    public int? DraftTemplateDayOfWeek { get; private set; }
    public TimeOnly? DraftArrivalFrom { get; private set; }
    public TimeOnly? DraftArrivalTo { get; private set; }
    public int? DraftLeadTimeDays { get; private set; }
    public bool HasDraft => DraftOwnerRole.HasValue;

    public static DemolitionContract Create(Guid id, Guid partnershipId, int templateDayOfWeek, TimeOnly arrivalFrom, TimeOnly arrivalTo, int leadTimeDays)
        => new(
            id: id,
            partnershipId: partnershipId,
            status: ContractStatus.Draft,
            templateDayOfWeek: templateDayOfWeek,
            arrivalFrom: arrivalFrom,
            arrivalTo: arrivalTo,
            leadTimeDays: leadTimeDays,
            cancellationFreeDays: DefaultCancellationFreeDays,
            deviationsRequireJustification: DefaultDeviationsRequireJustification,
            pendingAcceptanceByRole: PartyRole.None,
            draftOwnerRole: PartyRole.Client,
            draftTemplateDayOfWeek: templateDayOfWeek,
            draftArrivalFrom: arrivalFrom,
            draftArrivalTo: arrivalTo,
            draftLeadTimeDays: leadTimeDays);

    public IReadOnlyList<ContractFieldChange> UpdateTerms(
        int? templateDayOfWeek,
        TimeOnly? arrivalFrom,
        TimeOnly? arrivalTo,
        int? leadTimeDays)
    {
        var changes = new List<ContractFieldChange>();

        if (templateDayOfWeek.HasValue && templateDayOfWeek.Value != TemplateDayOfWeek)
        {
            if (templateDayOfWeek.Value is < 1 or > 7)
                throw new ArgumentOutOfRangeException(nameof(templateDayOfWeek), "TemplateDayOfWeek must be between 1 and 7.");

            changes.Add(new ContractFieldChange(
                Field: ContractField.TemplateDayOfWeek,
                OldValue: TemplateDayOfWeek.ToString(),
                NewValue: templateDayOfWeek.Value.ToString()));

            TemplateDayOfWeek = templateDayOfWeek.Value;
        }

        if (arrivalFrom.HasValue || arrivalTo.HasValue)
        {
            var newFrom = arrivalFrom ?? ArrivalFrom;
            var newTo = arrivalTo ?? ArrivalTo;

            if (newFrom >= newTo)
                throw new ArgumentException("Arrival window must have arrivalFrom earlier than arrivalTo.");

            if (newFrom != ArrivalFrom)
            {
                changes.Add(new ContractFieldChange(
                    Field: ContractField.ArrivalFrom,
                    OldValue: ArrivalFrom.ToString("HH:mm"),
                    NewValue: newFrom.ToString("HH:mm")));
                ArrivalFrom = newFrom;
            }

            if (newTo != ArrivalTo)
            {
                changes.Add(new ContractFieldChange(
                    Field: ContractField.ArrivalTo,
                    OldValue: ArrivalTo.ToString("HH:mm"),
                    NewValue: newTo.ToString("HH:mm")));
                ArrivalTo = newTo;
            }
        }

        if (leadTimeDays.HasValue && leadTimeDays.Value != LeadTimeDays)
        {
            if (leadTimeDays.Value < MinimumLeadTimeDays)
                throw new ArgumentOutOfRangeException(nameof(leadTimeDays), $"Lead time must be at least {MinimumLeadTimeDays} days.");

            changes.Add(new ContractFieldChange(
                Field: ContractField.LeadTimeDays,
                OldValue: LeadTimeDays.ToString(),
                NewValue: leadTimeDays.Value.ToString()));

            LeadTimeDays = leadTimeDays.Value;
        }

        return changes;
    }

    public IReadOnlyList<ContractFieldChange> SaveDraft(
        PartyRole draftOwnerRole,
        int? templateDayOfWeek,
        TimeOnly? arrivalFrom,
        TimeOnly? arrivalTo,
        int? leadTimeDays)
    {
        if (draftOwnerRole is PartyRole.None)
            throw new ArgumentException("DraftOwnerRole must not be None.", nameof(draftOwnerRole));

        if (Status is not (ContractStatus.Active or ContractStatus.Waiting or ContractStatus.Draft))
            throw new InvalidOperationException("Draft can be saved only for Active, Waiting or Draft contract.");

        if (DraftOwnerRole.HasValue && DraftOwnerRole.Value != draftOwnerRole)
            throw new InvalidOperationException("Draft can be edited only by current draft owner.");

        var currentTemplate = DraftTemplateDayOfWeek ?? TemplateDayOfWeek;
        var currentArrivalFrom = DraftArrivalFrom ?? ArrivalFrom;
        var currentArrivalTo = DraftArrivalTo ?? ArrivalTo;
        var currentLeadTimeDays = DraftLeadTimeDays ?? LeadTimeDays;

        var nextTemplate = templateDayOfWeek ?? currentTemplate;
        var nextArrivalFrom = arrivalFrom ?? currentArrivalFrom;
        var nextArrivalTo = arrivalTo ?? currentArrivalTo;
        var nextLeadTimeDays = leadTimeDays ?? currentLeadTimeDays;

        ValidateTerms(nextTemplate, nextArrivalFrom, nextArrivalTo, nextLeadTimeDays);

        var changes = new List<ContractFieldChange>();
        if (nextTemplate != currentTemplate)
        {
            changes.Add(new ContractFieldChange(
                Field: ContractField.TemplateDayOfWeek,
                OldValue: currentTemplate.ToString(),
                NewValue: nextTemplate.ToString()));
        }

        if (nextArrivalFrom != currentArrivalFrom)
        {
            changes.Add(new ContractFieldChange(
                Field: ContractField.ArrivalFrom,
                OldValue: currentArrivalFrom.ToString("HH:mm"),
                NewValue: nextArrivalFrom.ToString("HH:mm")));
        }

        if (nextArrivalTo != currentArrivalTo)
        {
            changes.Add(new ContractFieldChange(
                Field: ContractField.ArrivalTo,
                OldValue: currentArrivalTo.ToString("HH:mm"),
                NewValue: nextArrivalTo.ToString("HH:mm")));
        }

        if (nextLeadTimeDays != currentLeadTimeDays)
        {
            changes.Add(new ContractFieldChange(
                Field: ContractField.LeadTimeDays,
                OldValue: currentLeadTimeDays.ToString(),
                NewValue: nextLeadTimeDays.ToString()));
        }

        DraftOwnerRole = draftOwnerRole;
        DraftTemplateDayOfWeek = nextTemplate;
        DraftArrivalFrom = nextArrivalFrom;
        DraftArrivalTo = nextArrivalTo;
        DraftLeadTimeDays = nextLeadTimeDays;

        if (Status is ContractStatus.Waiting or ContractStatus.Draft)
        {
            Status = ContractStatus.Draft;
            PendingAcceptanceByRole = PartyRole.None;
        }

        return changes;
    }

    public IReadOnlyList<ContractFieldChange> SendDraft(PartyRole actorRole)
    {
        if (actorRole is PartyRole.None)
            throw new ArgumentException("Actor role must not be None.", nameof(actorRole));

        if (Status is not (ContractStatus.Draft or ContractStatus.Active))
            throw new InvalidOperationException("Only Draft or Active contract with draft can be sent.");

        if (!DraftOwnerRole.HasValue ||
            !DraftTemplateDayOfWeek.HasValue ||
            !DraftArrivalFrom.HasValue ||
            !DraftArrivalTo.HasValue ||
            !DraftLeadTimeDays.HasValue)
            throw new InvalidOperationException("Draft is missing required draft terms.");

        if (DraftOwnerRole.Value != actorRole)
            throw new InvalidOperationException("Only draft owner can send draft.");

        var changes = new List<ContractFieldChange>();
        if (TemplateDayOfWeek != DraftTemplateDayOfWeek.Value)
        {
            changes.Add(new ContractFieldChange(
                Field: ContractField.TemplateDayOfWeek,
                OldValue: TemplateDayOfWeek.ToString(),
                NewValue: DraftTemplateDayOfWeek.Value.ToString()));
        }

        if (ArrivalFrom != DraftArrivalFrom.Value)
        {
            changes.Add(new ContractFieldChange(
                Field: ContractField.ArrivalFrom,
                OldValue: ArrivalFrom.ToString("HH:mm"),
                NewValue: DraftArrivalFrom.Value.ToString("HH:mm")));
        }

        if (ArrivalTo != DraftArrivalTo.Value)
        {
            changes.Add(new ContractFieldChange(
                Field: ContractField.ArrivalTo,
                OldValue: ArrivalTo.ToString("HH:mm"),
                NewValue: DraftArrivalTo.Value.ToString("HH:mm")));
        }

        if (LeadTimeDays != DraftLeadTimeDays.Value)
        {
            changes.Add(new ContractFieldChange(
                Field: ContractField.LeadTimeDays,
                OldValue: LeadTimeDays.ToString(),
                NewValue: DraftLeadTimeDays.Value.ToString()));
        }

        TemplateDayOfWeek = DraftTemplateDayOfWeek.Value;
        ArrivalFrom = DraftArrivalFrom.Value;
        ArrivalTo = DraftArrivalTo.Value;
        LeadTimeDays = DraftLeadTimeDays.Value;

        ClearDraft();
        Status = ContractStatus.Waiting;
        PendingAcceptanceByRole = OtherSide(actorRole);

        return changes;
    }

    public void Accept()
    {
        Status = ContractStatus.Active;
        PendingAcceptanceByRole = PartyRole.None;
    }

    public void Close()
    {
        ClearDraft();
        Status = ContractStatus.Closed;
        PendingAcceptanceByRole = PartyRole.None;
    }

    public void RestartAsDraft(PartyRole actorRole, int templateDayOfWeek, TimeOnly arrivalFrom, TimeOnly arrivalTo, int leadTimeDays)
    {
        if (Status != ContractStatus.Closed)
            throw new InvalidOperationException("Only closed contract can be restarted.");

        if (actorRole != PartyRole.Client)
            throw new InvalidOperationException("Only client can restart closed contract.");

        ValidateTerms(templateDayOfWeek, arrivalFrom, arrivalTo, leadTimeDays);

        TemplateDayOfWeek = templateDayOfWeek;
        ArrivalFrom = arrivalFrom;
        ArrivalTo = arrivalTo;
        LeadTimeDays = leadTimeDays;

        DraftOwnerRole = actorRole;
        DraftTemplateDayOfWeek = templateDayOfWeek;
        DraftArrivalFrom = arrivalFrom;
        DraftArrivalTo = arrivalTo;
        DraftLeadTimeDays = leadTimeDays;
        PendingAcceptanceByRole = PartyRole.None;
        Status = ContractStatus.Draft;
    }

    private static PartyRole OtherSide(PartyRole role)
        => role switch
        {
            PartyRole.Client => PartyRole.Contractor,
            PartyRole.Contractor => PartyRole.Client,
            _ => PartyRole.None,
        };

    private void ClearDraft()
    {
        DraftOwnerRole = null;
        DraftTemplateDayOfWeek = null;
        DraftArrivalFrom = null;
        DraftArrivalTo = null;
        DraftLeadTimeDays = null;
    }

    private static void ValidateTerms(
        int? templateDayOfWeek,
        TimeOnly? arrivalFrom,
        TimeOnly? arrivalTo,
        int? leadTimeDays,
        string argumentNamePrefix = "")
    {
        if (!templateDayOfWeek.HasValue || !arrivalFrom.HasValue || !arrivalTo.HasValue || !leadTimeDays.HasValue)
            throw new ArgumentException("All contract terms must be provided.");

        if (templateDayOfWeek.Value is < 1 or > 7)
            throw new ArgumentOutOfRangeException($"{argumentNamePrefix}TemplateDayOfWeek", "TemplateDayOfWeek must be between 1 and 7.");

        if (arrivalFrom.Value >= arrivalTo.Value)
            throw new ArgumentException("Arrival window must have arrivalFrom earlier than arrivalTo.");

        if (leadTimeDays.Value < MinimumLeadTimeDays)
            throw new ArgumentOutOfRangeException($"{argumentNamePrefix}LeadTimeDays", $"Lead time must be at least {MinimumLeadTimeDays} days.");
    }
}
