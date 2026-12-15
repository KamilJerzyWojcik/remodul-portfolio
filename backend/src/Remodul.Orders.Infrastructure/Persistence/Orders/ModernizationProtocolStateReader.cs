using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

// Reads the latest ModernizationProtocolUpdated history entry and
// projects it into a ModernizationProtocolStateSnapshot consumed by
// the upload + approve handlers.
public sealed class ModernizationProtocolStateReader(
    OrderStateHistoryEntryReader historyEntryReader,
    DbContext db)
{
    private readonly OrderStateHistoryEntryReader _historyEntryReader = historyEntryReader;
    private readonly DbContext _db = db;

    // Batch variant: returns the set of order ids whose latest
    // ModernizationProtocolUpdated history entry is in the approved
    // review status. Reused by the list/calendar readers to drive
    // calendar completeness + partner task completion without N+1.
    public async Task<IReadOnlySet<Guid>> ReadApprovedByOrderIds(IReadOnlyCollection<Guid> orderIds, CancellationToken ct)
    {
        if (orderIds.Count == 0)
            return new HashSet<Guid>();

        var idSet = orderIds.ToHashSet();
        var entries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => idSet.Contains(x.OrderId) && x.EventType == ModernizationProtocolVocabulary.HistoryEventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        var approved = new HashSet<Guid>();
        foreach (var group in entries.GroupBy(x => x.OrderId))
        {
            if (IsApprovedPayload(group.First().PayloadJson))
                approved.Add(group.Key);
        }

        return approved;
    }

    private static bool IsApprovedPayload(string? payloadJson)
    {
        var payload = OrdersV2PayloadRules.ParsePayload(payloadJson);
        var signedSubmission = payload?["signedSubmission"] as JsonObject;
        var reviewStatus = (string?)signedSubmission?["reviewStatus"];
        return string.Equals(reviewStatus, ModernizationProtocolVocabulary.ReviewStatusApproved, StringComparison.Ordinal);
    }

    public async Task<ModernizationProtocolStateSnapshot> Read(Guid orderId, CancellationToken ct)
    {
        var latest = await _historyEntryReader.GetLatest(orderId, ModernizationProtocolVocabulary.HistoryEventType, ct);
        var payload = OrdersV2PayloadRules.ParsePayload(latest?.PayloadJson);
        if (payload is null)
            return ModernizationProtocolStateSnapshot.Empty;

        var generated = payload["generated"] as JsonObject;
        var signedSubmission = payload["signedSubmission"] as JsonObject;
        var attachments = ReadAttachments(signedSubmission);
        var signedStoredPath = (string?)signedSubmission?["storedPath"];
        var signedFileName = (string?)signedSubmission?["fileName"];
        if (attachments.Count == 0 && !string.IsNullOrWhiteSpace(signedStoredPath))
        {
            attachments = [
                new ModernizationProtocolSignedAttachmentSnapshot(
                    FileName: string.IsNullOrWhiteSpace(signedFileName) ? "signed-modernization-protocol.pdf" : signedFileName!,
                    StoredPath: signedStoredPath!,
                    ContentType: ModernizationProtocolVocabulary.PdfContentType,
                    UploadedAtUtc: (string?)signedSubmission?["submittedAtUtc"])
            ];
        }

        var packageKind = (string?)signedSubmission?["kind"];
        if (string.IsNullOrWhiteSpace(packageKind) && !string.IsNullOrWhiteSpace(signedStoredPath))
            packageKind = ModernizationProtocolVocabulary.PackageKindPdf;

        return new ModernizationProtocolStateSnapshot(
            GeneratedFileName: (string?)generated?["fileName"],
            GeneratedStoredPath: (string?)generated?["storedPath"],
            GeneratedAtUtc: (string?)generated?["generatedAtUtc"],
            SignedSubmissionId: (string?)signedSubmission?["submissionId"],
            SignedPackageKind: packageKind,
            SignedFilesCount: ReadInt(signedSubmission, "filesCount") ?? attachments.Count,
            SignedAttachments: attachments,
            SignedStoredPath: signedStoredPath,
            SignedFileName: signedFileName,
            SignedSubmittedAtUtc: (string?)signedSubmission?["submittedAtUtc"],
            SignedReviewStatus: (string?)signedSubmission?["reviewStatus"],
            SignedApprovedAtUtc: (string?)signedSubmission?["approvedAtUtc"],
            SignedApprovedByAccountId: (string?)signedSubmission?["approvedByAccountId"],
            CoordinatorComment: (string?)signedSubmission?["coordinatorComment"],
            RevisionRequestedAtUtc: (string?)signedSubmission?["revisionRequestedAtUtc"]);
    }

    private static IReadOnlyList<ModernizationProtocolSignedAttachmentSnapshot> ReadAttachments(JsonObject? signedSubmission)
    {
        if (signedSubmission?["attachments"] is not JsonArray attachmentsNode)
            return [];

        var attachments = new List<ModernizationProtocolSignedAttachmentSnapshot>();
        foreach (var node in attachmentsNode)
        {
            if (node is not JsonObject attachment)
                continue;

            var fileName = (string?)attachment["fileName"];
            var storedPath = (string?)attachment["storedPath"];
            if (string.IsNullOrWhiteSpace(fileName) || string.IsNullOrWhiteSpace(storedPath))
                continue;

            attachments.Add(new ModernizationProtocolSignedAttachmentSnapshot(
                FileName: fileName!,
                StoredPath: storedPath!,
                ContentType: (string?)attachment["contentType"] ?? ModernizationProtocolVocabulary.PdfContentType,
                UploadedAtUtc: (string?)attachment["uploadedAtUtc"]));
        }

        return attachments;
    }

    private static int? ReadInt(JsonObject? payload, string propertyName)
        => int.TryParse(payload?[propertyName]?.ToString(), out var value) ? value : null;
}

public sealed record ModernizationProtocolSignedAttachmentSnapshot(
    string FileName,
    string StoredPath,
    string ContentType,
    string? UploadedAtUtc);

public sealed record ModernizationProtocolStateSnapshot(
    string? GeneratedFileName,
    string? GeneratedStoredPath,
    string? GeneratedAtUtc,
    string? SignedSubmissionId,
    string? SignedPackageKind,
    int SignedFilesCount,
    IReadOnlyList<ModernizationProtocolSignedAttachmentSnapshot> SignedAttachments,
    string? SignedStoredPath,
    string? SignedFileName,
    string? SignedSubmittedAtUtc,
    string? SignedReviewStatus,
    string? SignedApprovedAtUtc,
    string? SignedApprovedByAccountId,
    string? CoordinatorComment,
    string? RevisionRequestedAtUtc)
{
    public static ModernizationProtocolStateSnapshot Empty { get; } = new(
        null, null, null,
        null, null, 0, [],
        null, null, null, null,
        null, null, null, null);

    public bool IsGenerated => !string.IsNullOrWhiteSpace(GeneratedFileName);
    public bool HasSignedSubmission => !string.IsNullOrWhiteSpace(SignedSubmissionId);
    public bool IsApproved => string.Equals(SignedReviewStatus, ModernizationProtocolVocabulary.ReviewStatusApproved, StringComparison.Ordinal);
    public bool IsPending => string.Equals(SignedReviewStatus, ModernizationProtocolVocabulary.ReviewStatusPending, StringComparison.Ordinal);
    public bool IsRevisionRequested => string.Equals(SignedReviewStatus, ModernizationProtocolVocabulary.ReviewStatusRevisionRequested, StringComparison.Ordinal);
}
