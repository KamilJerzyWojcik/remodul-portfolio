namespace Remodul.Orders.Application.UseCases.WorkDocumentation;

public enum WorkDocumentationEventKind
{
    GeneratedPdfUpdated,
    CoordinatorApproved,
    ExecutionSealed,
}

public enum WorkDocumentationStorageFolder
{
    GeneratedPdf,
    SealedPdf,
}

public enum WorkDocumentationRealtimeChangeKind
{
    GeneratedPdf,
    SealedPdf,
    CoordinatorApproval,
}

public static class WorkDocumentationVocabulary
{
    public static string ToWire(WorkDocumentationEventKind kind)
        => kind switch
        {
            WorkDocumentationEventKind.GeneratedPdfUpdated => "GeneratedWorkDocumentationPdfUpdated",
            WorkDocumentationEventKind.CoordinatorApproved => "WorkDocumentationApproved",
            WorkDocumentationEventKind.ExecutionSealed => "WorkDocumentationSealed",
            _ => string.Empty,
        };

    public static bool TryParseEventKind(string? value, out WorkDocumentationEventKind kind)
    {
        kind = Normalize(value) switch
        {
            "generatedworkdocumentationpdfupdated" => WorkDocumentationEventKind.GeneratedPdfUpdated,
            "workdocumentationapproved" => WorkDocumentationEventKind.CoordinatorApproved,
            "workdocumentationsealed" => WorkDocumentationEventKind.ExecutionSealed,
            _ => default,
        };

        return Normalize(value) is
            "generatedworkdocumentationpdfupdated"
            or "workdocumentationapproved"
            or "workdocumentationsealed";
    }

    public static string ToStorageFolder(WorkDocumentationStorageFolder folder)
        => folder switch
        {
            WorkDocumentationStorageFolder.GeneratedPdf => "generated-work-documentation",
            WorkDocumentationStorageFolder.SealedPdf => "sealed-work-documentation",
            _ => string.Empty,
        };

    public static string ToWire(WorkDocumentationRealtimeChangeKind kind)
        => kind switch
        {
            WorkDocumentationRealtimeChangeKind.GeneratedPdf => "work_documentation_pdf",
            WorkDocumentationRealtimeChangeKind.SealedPdf => "sealed_work_documentation_pdf",
            WorkDocumentationRealtimeChangeKind.CoordinatorApproval => "work_documentation_approval",
            _ => string.Empty,
        };

    private static string? Normalize(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim().ToLowerInvariant();
}
