using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Documents.WorkDocumentationPdf;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersWorkDocumentationPdfSourceBuilder(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    IIamContractorBrandingReadPort iamContractorBrandingReadPort,
    IOrderDocumentStorage documentStorage,
    DuringObjectTopologyReader duringObjectTopologyReader)
{
    private static readonly string ForemanMediaArchivedEventType =
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.MediaArchived);
    private static readonly string ForemanMediaCompletedEventType =
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.MediaCompleted);
    private static readonly string ForemanMediaTagsUpdatedEventType =
        ForemanHistoryEventKindPersistenceMapper.ToWire(ForemanHistoryEventKind.MediaTagsUpdated);
    private static readonly string BeforeMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before);
    private static readonly string DuringMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.During);
    private static readonly string AfterMediaContext =
        ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.After);

    private static readonly IReadOnlyDictionary<string, string> DuringShotLabels =
        new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            [ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Front)] = "Przod",
            [ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Left)] = "Lewa strona",
            [ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Right)] = "Prawa strona",
            [ForemanWorkflowVocabularyWireMapper.ToWire(ForemanShotKey.Back)] = "Tyl",
        };

    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly IIamContractorBrandingReadPort _iamContractorBrandingReadPort = iamContractorBrandingReadPort;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly DuringObjectTopologyReader _duringObjectTopologyReader = duringObjectTopologyReader;

    public async Task<WorkDocumentationPdfDocument> Build(OrderV2OrderEntity order, bool isDraft, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(order);

        var companyAccounts = await _iamOrdersAccountManagementPort.GetByIds(
            [order.ClientAccountId, order.ContractorAccountId],
            ct);
        var clientCompanyName = companyAccounts.TryGetValue(order.ClientAccountId, out var clientAccount)
            ? NormalizeText(clientAccount.CompanyName, "Klient")
            : "Klient";
        var contractorCompanyName = companyAccounts.TryGetValue(order.ContractorAccountId, out var contractorAccount)
            ? NormalizeText(contractorAccount.CompanyName, "Wykonawca")
            : "Wykonawca";
        var contractorBranding = await _iamContractorBrandingReadPort.GetByAccountId(order.ContractorAccountId, ct);
        var contractorBrandingName = contractorBranding is null
            ? contractorCompanyName
            : NormalizeText(contractorBranding.CompanyName, contractorCompanyName);

        var completedMedia = await LoadCompletedMedia(order.Id, ct);
        var beforePhotos = await BuildStepPhotos(completedMedia, BeforeMediaContext, ct);
        var afterPhotos = await BuildStepPhotos(completedMedia, AfterMediaContext, ct);
        var duringObjectGroups = await BuildDuringObjects(order.Id, completedMedia, ct);
        var disposalItems = await ReadDisposalItems(order.Id, ct);

        return new WorkDocumentationPdfDocument(
            Metadata: new WorkDocumentationPdfMetadata(
                OrderNumber: order.OrderNumber,
                ClientCompanyName: clientCompanyName,
                ContractorCompanyName: contractorBrandingName,
                Location: await ReadLocation(order, ct),
                ExecutionDateLabel: order.ExecutionDate.ToString("dd.MM.yyyy"),
                IsDraft: isDraft),
            Branding: new WorkDocumentationPdfBranding(
                CompanyName: contractorBrandingName,
                LogoDataUrl: contractorBranding?.LogoDataUrl,
                WatermarkText: BuildWatermarkText(contractorBrandingName),
                DraftBadgeText: isDraft ? "Wersja robocza" : null),
            BeforePhotos: beforePhotos,
            DuringObjects: duringObjectGroups.RegularObjects,
            ClientWarehouseObjects: duringObjectGroups.ClientWarehouseObjects,
            DisposalItems: disposalItems,
            AfterPhotos: afterPhotos);
    }

    private async Task<IReadOnlyList<WorkDocumentationPdfDisposalItem>> ReadDisposalItems(Guid orderId, CancellationToken ct)
    {
        var payloadJson = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "CoordinatorDisposalObjectsUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);

        if (string.IsNullOrWhiteSpace(payloadJson))
            return [];

        JsonObject? payload;
        try
        {
            payload = JsonNode.Parse(payloadJson) as JsonObject;
        }
        catch
        {
            return [];
        }

        if (payload?["disposalObjects"] is not JsonArray array || array.Count == 0)
            return [];

        var items = new List<WorkDocumentationPdfDisposalItem>();
        foreach (var node in array)
        {
            if (node is not JsonObject obj)
                continue;

            var name = obj["Name"]?.ToString() ?? obj["name"]?.ToString();
            if (string.IsNullOrWhiteSpace(name))
                continue;

            var quantity = obj["Quantity"]?.GetValue<int?>() ?? obj["quantity"]?.GetValue<int?>() ?? 1;
            items.Add(new WorkDocumentationPdfDisposalItem(name.Trim(), Math.Max(1, quantity)));
        }

        return items;
    }

    private async Task<string> ReadLocation(OrderV2OrderEntity order, CancellationToken ct)
    {
        var payloadJson = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == order.Id && x.EventType == "OrderCreated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .FirstOrDefaultAsync(ct);

        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        var location = OrdersV2PayloadRules.ResolveOrderLocation(order.Location, payload);
        return NormalizeText(location, "-");
    }

    private async Task<IReadOnlyList<WorkDocumentationPdfPhoto>> BuildStepPhotos(
        IReadOnlyList<CompletedForemanMediaItem> completedMedia,
        string context,
        CancellationToken ct)
    {
        var photos = new List<WorkDocumentationPdfPhoto>();
        foreach (var item in completedMedia
                     .Where(x => string.Equals(x.Context, context, StringComparison.OrdinalIgnoreCase))
                     .OrderBy(x => x.CompletedAt)
                     .ThenBy(x => x.MediaId, StringComparer.Ordinal))
        {
            photos.Add(await BuildPhoto(item, ct));
        }

        return photos;
    }

    private async Task<DuringObjectGroups> BuildDuringObjects(
        Guid orderId,
        IReadOnlyList<CompletedForemanMediaItem> completedMedia,
        CancellationToken ct)
    {
        var topology = await _duringObjectTopologyReader.Read(orderId, ct);
        if (topology.Objects.Count == 0)
            return DuringObjectGroups.Empty;

        var duringMedia = completedMedia
            .Where(x => string.Equals(x.Context, DuringMediaContext, StringComparison.OrdinalIgnoreCase))
            .ToList();
        var mediaById = duringMedia
            .GroupBy(x => x.MediaId, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
        var mediaByClientId = duringMedia
            .Where(x => !string.IsNullOrWhiteSpace(x.ClientMediaId))
            .GroupBy(x => x.ClientMediaId!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);

        var regularObjects = new List<WorkDocumentationPdfDuringObject>();
        var clientWarehouseObjects = new List<WorkDocumentationPdfDuringObject>();
        foreach (var item in topology.Objects)
        {
            var pdfObject = await BuildDuringObject(item, duringMedia, topology, mediaById, mediaByClientId, ct);
            if (item.IsClientWarehouse)
            {
                if (item.IsMissingOnStore || item.Cancellation is not null || HasAnyPhoto(pdfObject))
                    clientWarehouseObjects.Add(pdfObject);
                continue;
            }

            regularObjects.Add(pdfObject);
        }

        return new DuringObjectGroups(regularObjects, clientWarehouseObjects);
    }

    private async Task<WorkDocumentationPdfDuringObject> BuildDuringObject(
        DuringObjectTopologyItem item,
        IReadOnlyList<CompletedForemanMediaItem> duringMedia,
        DuringObjectTopologySnapshot topology,
        IReadOnlyDictionary<string, CompletedForemanMediaItem> mediaById,
        IReadOnlyDictionary<string, CompletedForemanMediaItem> mediaByClientId,
        CancellationToken ct)
    {
        if (item.Cancellation is not null)
        {
            return new WorkDocumentationPdfDuringObject(
                ObjectId: item.ObjectId,
                Title: NormalizeText(item.Name, "Obiekt"),
                Subtitle: $"Zaliczone bez zdjec. Powod: {item.Cancellation.Reason}",
                Shots: [],
                ExtraPhotos: []);
        }

        if (item.IsMissingOnStore)
        {
            return new WorkDocumentationPdfDuringObject(
                ObjectId: item.ObjectId,
                Title: NormalizeText(item.Name, "Obiekt"),
                Subtitle: "Obiektu nie ma na sklepie",
                Shots: [],
                ExtraPhotos: []);
        }

        var shots = new List<WorkDocumentationPdfDuringShot>();
        foreach (var slotKey in DuringShotLabels.Keys)
        {
            var media = ResolveDuringShotMedia(item.ObjectId, slotKey, topology, mediaById, mediaByClientId);
            shots.Add(
                new WorkDocumentationPdfDuringShot(
                    SlotKey: slotKey,
                    SlotLabel: DuringShotLabels[slotKey],
                    Photo: media is null ? null : await BuildPhoto(media, ct)));
        }

        var extraPhotos = new List<WorkDocumentationPdfPhoto>();
        foreach (var photo in duringMedia
                     .Where(x => string.Equals(x.ObjectId, item.ObjectId, StringComparison.Ordinal) && string.IsNullOrWhiteSpace(x.ShotKey))
                     .OrderByDescending(x => x.CompletedAt)
                     .ThenBy(x => x.MediaId, StringComparer.Ordinal))
        {
            extraPhotos.Add(await BuildPhoto(photo, ct));
        }

        return new WorkDocumentationPdfDuringObject(
            ObjectId: item.ObjectId,
            Title: NormalizeText(item.Name, "Obiekt"),
            Subtitle: BuildDuringSubtitle(item.Tag, item.StatusLabel),
            Shots: shots,
            ExtraPhotos: extraPhotos);
    }

    private static CompletedForemanMediaItem? ResolveDuringShotMedia(
        string objectId,
        string slotKey,
        DuringObjectTopologySnapshot topology,
        IReadOnlyDictionary<string, CompletedForemanMediaItem> mediaById,
        IReadOnlyDictionary<string, CompletedForemanMediaItem> mediaByClientId)
    {
        if (!topology.LatestShots.TryGetValue((objectId, slotKey), out var shot))
            return null;

        if (!string.IsNullOrWhiteSpace(shot.MediaId) && mediaById.TryGetValue(shot.MediaId, out var media))
            return media;

        return !string.IsNullOrWhiteSpace(shot.ClientPhotoId) && mediaByClientId.TryGetValue(shot.ClientPhotoId, out media)
            ? media
            : null;
    }

    private async Task<WorkDocumentationPdfPhoto> BuildPhoto(CompletedForemanMediaItem item, CancellationToken ct)
        => new(
            Id: item.MediaId,
            Tags: BuildPhotoTags(item),
            TimestampLabel: item.CompletedAt.ToLocalTime().ToString("dd.MM.yyyy HH:mm"),
            DataUrl: await TryBuildDataUrl(item, ct));

    private async Task<string?> TryBuildDataUrl(CompletedForemanMediaItem item, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(item.StoredPath)
            || string.IsNullOrWhiteSpace(item.ContentType)
            || !item.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase)
            || !_documentStorage.IsPathWithinRoot(item.StoredPath))
        {
            return null;
        }

        var stream = await _documentStorage.OpenRead(item.StoredPath, ct);
        if (stream is null)
            return null;

        await using (stream)
        await using (var buffer = new MemoryStream())
        {
            await stream.CopyToAsync(buffer, ct);
            if (buffer.Length == 0)
                return null;

            // Downscale full-resolution camera photos before inlining them as base64. Without this,
            // Chromium decodes every photo to a raw RGBA bitmap at once during PDF rendering and
            // exhausts the Cloud Run memory limit (OOM / signal 9). The helper is best-effort and
            // returns the original bytes untouched when the input is small or not a decodable image.
            var (bytes, contentType) = PdfPhotoDownscaler.DownscaleForPdf(buffer.ToArray(), item.ContentType);
            return $"data:{contentType};base64,{Convert.ToBase64String(bytes)}";
        }
    }

    private async Task<List<CompletedForemanMediaItem>> LoadCompletedMedia(Guid orderId, CancellationToken ct)
    {
        var archivedMediaIds = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == ForemanMediaArchivedEventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);
        var archivedLookup = archivedMediaIds
            .Select(payload => ReadPayloadString(payload, "mediaId"))
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .ToHashSet(StringComparer.Ordinal);

        var latestTagsByMediaId = await LoadLatestTags(orderId, ct);
        var completedMedia = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == ForemanMediaCompletedEventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        return completedMedia
            .Select(entry => BuildCompletedForemanMediaItem(entry, latestTagsByMediaId))
            .Where(item => !string.IsNullOrWhiteSpace(item.MediaId) && !archivedLookup.Contains(item.MediaId))
            .ToList();
    }

    private async Task<Dictionary<string, TagSnapshot>> LoadLatestTags(Guid orderId, CancellationToken ct)
    {
        var latestTagUpdates = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == ForemanMediaTagsUpdatedEventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        return latestTagUpdates
            .Select(payload => new TagSnapshot(
                MediaId: ReadPayloadString(payload, "mediaId"),
                TagValue: ReadPayloadString(payload, "tagValue"),
                AdditionalTags: ReadAdditionalTags(payload)))
            .Where(x => !string.IsNullOrWhiteSpace(x.MediaId))
            .GroupBy(x => x.MediaId!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
    }

    private static CompletedForemanMediaItem BuildCompletedForemanMediaItem(
        OrderV2HistoryEntryEntity entry,
        IReadOnlyDictionary<string, TagSnapshot> latestTagsByMediaId)
    {
        var mediaId = ReadPayloadString(entry.PayloadJson, "mediaId");
        latestTagsByMediaId.TryGetValue(mediaId, out var latestTag);

        return new CompletedForemanMediaItem(
            MediaId: mediaId,
            Context: ReadPayloadString(entry.PayloadJson, "context"),
            ObjectId: ReadPayloadString(entry.PayloadJson, "objectId"),
            ShotKey: ReadPayloadString(entry.PayloadJson, "shotKey"),
            ClientMediaId: ReadPayloadString(entry.PayloadJson, "clientMediaId"),
            TagValue: string.IsNullOrWhiteSpace(latestTag?.TagValue) ? ReadPayloadString(entry.PayloadJson, "tagValue") : latestTag.TagValue,
            AdditionalTags: latestTag?.AdditionalTags.Count > 0 ? latestTag.AdditionalTags : ReadAdditionalTags(entry.PayloadJson),
            StoredPath: ReadPayloadString(entry.PayloadJson, "storedPath"),
            ContentType: ReadPayloadString(entry.PayloadJson, "contentType"),
            CompletedAt: ReadPayloadDateTimeOffset(entry.PayloadJson, "createdAt") ?? entry.OccurredAt);
    }

    private static DateTimeOffset? ReadPayloadDateTimeOffset(string? payloadJson, string key)
    {
        var raw = ReadPayloadString(payloadJson, key);
        return DateTimeOffset.TryParse(raw, out var parsed) ? parsed : null;
    }

    private static IReadOnlyList<string> BuildPhotoTags(CompletedForemanMediaItem item)
    {
        var tags = new List<string>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        AddTag(tags, seen, item.TagValue);
        foreach (var tag in item.AdditionalTags)
            AddTag(tags, seen, tag);

        return tags;
    }

    private static List<string> ReadAdditionalTags(string? payloadJson)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        return payload is null ? [] : ReadAdditionalTags(payload);
    }

    private static List<string> ReadAdditionalTags(JsonObject payload)
    {
        if (!payload.TryGetPropertyValue("additionalTags", out var node) || node is not JsonArray array)
            return [];

        var tags = new List<string>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var item in array.OfType<JsonObject>())
        {
            var value = OrdersV2PayloadRules.ReadPayloadString(item, "value");
            if (string.IsNullOrWhiteSpace(value))
                value = OrdersV2PayloadRules.ReadPayloadString(item, "Value");

            AddTag(tags, seen, value);
        }

        return tags;
    }

    private static string ReadPayloadString(string? payloadJson, string key)
        => OrdersV2PayloadRules.ReadPayloadString(OrdersV2PayloadRules.ParsePayload(payloadJson), key).Trim();

    private static string? BuildDuringSubtitle(string? tag, string? statusLabel)
    {
        var parts = new[] { NormalizeOptionalText(tag), NormalizeOptionalText(statusLabel) }
            .Where(part => !string.IsNullOrWhiteSpace(part))
            .ToList();
        return parts.Count == 0 ? null : string.Join(" • ", parts);
    }

    private static bool HasAnyPhoto(WorkDocumentationPdfDuringObject item)
        => item.ExtraPhotos.Count > 0 || item.Shots.Any(x => x.Photo is not null);

    private static void AddTag(ICollection<string> tags, ISet<string> seen, string? candidate)
    {
        var normalized = NormalizeOptionalText(candidate);
        if (normalized is null || !seen.Add(normalized))
            return;

        tags.Add(normalized);
    }

    private static string BuildWatermarkText(string companyName)
        => NormalizeText(companyName, "Partner").ToUpperInvariant();

    private static string NormalizeText(string? value, string fallback)
        => string.IsNullOrWhiteSpace(value) ? fallback : value.Trim();

    private static string? NormalizeOptionalText(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private sealed record CompletedForemanMediaItem(
        string MediaId,
        string Context,
        string? ObjectId,
        string? ShotKey,
        string? ClientMediaId,
        string? TagValue,
        IReadOnlyList<string> AdditionalTags,
        string? StoredPath,
        string? ContentType,
        DateTimeOffset CompletedAt);

    private sealed record TagSnapshot(string MediaId, string? TagValue, IReadOnlyList<string> AdditionalTags);

    private sealed record DuringObjectGroups(
        IReadOnlyList<WorkDocumentationPdfDuringObject> RegularObjects,
        IReadOnlyList<WorkDocumentationPdfDuringObject> ClientWarehouseObjects)
    {
        internal static DuringObjectGroups Empty { get; } = new([], []);
    }
}
