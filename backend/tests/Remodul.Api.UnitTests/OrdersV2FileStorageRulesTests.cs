using System.Text.RegularExpressions;
using System.Text.Json.Nodes;

namespace Remodul.Api.UnitTests;

public sealed class OrdersV2FileStorageRulesTests
{
    [Theory]
    [InlineData("old", true, "oldTechnologyPdf", "old-technology.pdf")]
    [InlineData("new", true, "newTechnologyPdf", "new-technology.pdf")]
    [InlineData("legacy", false, "", "")]
    public void Technical_pdf_field_resolution_rule_is_preserved(string technology, bool expectedResult, string expectedField, string expectedFallback)
    {
        var result = OrdersV2FileStorageRules.TryResolveTechnicalPdfField(technology, out var fieldName, out var fallbackFileName);

        Assert.Equal(expectedResult, result);
        Assert.Equal(expectedField, fieldName);
        Assert.Equal(expectedFallback, fallbackFileName);
    }

    [Fact]
    public void Timestamped_file_name_generation_preserves_extension_and_format()
    {
        var generatedPdf = OrdersV2FileStorageRules.BuildTimestampedPdfStorageFileName("work-documentation.pdf", "fallback.pdf");
        var generatedAny = OrdersV2FileStorageRules.BuildTimestampedStorageFileName("photo.jpg", "fallback.bin");

        Assert.Matches(@"^work-documentation_\d{17}\.pdf$", generatedPdf);
        Assert.Matches(@"^photo_\d{17}\.jpg$", generatedAny);
    }

    [Fact]
    public void Remove_timestamp_from_storage_file_name_rule_is_preserved()
    {
        var original = OrdersV2FileStorageRules.RemoveTimestampFromStorageFileName("work-documentation_20260301121212001.pdf");
        var unchanged = OrdersV2FileStorageRules.RemoveTimestampFromStorageFileName("work-documentation-final.pdf");

        Assert.Equal("work-documentation.pdf", original);
        Assert.Equal("work-documentation-final.pdf", unchanged);
    }

    [Fact]
    public void File_name_sanitization_and_pdf_suffix_rules_are_preserved()
    {
        var sanitizedDisplay = OrdersV2FileStorageRules.SanitizeDisplayFileName("..\\unsafe?.txt", "fallback.txt");
        var sanitizedStorage = OrdersV2FileStorageRules.SanitizeStorageFileName("..\\unsafe?.txt", "fallback.txt");
        var sanitizedPdfDisplay = OrdersV2FileStorageRules.SanitizePdfDisplayFileName("report", "fallback.pdf");
        var sanitizedPdf = OrdersV2FileStorageRules.SanitizePdfFileName("report", "fallback.pdf");

        Assert.Contains("unsafe", sanitizedDisplay);
        Assert.Contains("unsafe", sanitizedStorage);
        Assert.EndsWith(".pdf", sanitizedPdfDisplay, StringComparison.OrdinalIgnoreCase);
        Assert.EndsWith(".pdf", sanitizedPdf, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Path_within_root_rule_is_preserved()
    {
        var root = Path.Combine(Path.GetTempPath(), $"orders-root-{Guid.NewGuid():N}");
        var child = Path.Combine(root, "a", "b", "file.pdf");
        var outside = Path.GetFullPath(Path.Combine(root, "..", "outside", "file.pdf"));

        Assert.True(OrdersV2FileStorageRules.IsPathWithinRoot(child, root));
        Assert.False(OrdersV2FileStorageRules.IsPathWithinRoot(outside, root));
    }

    [Fact]
    public void WorkDocumentation_and_technical_file_name_resolution_rules_are_preserved()
    {
        var settlementPayload = new JsonObject
        {
            ["workDocumentationStoredPath"] = "C:/RemodulFiles/order-1/work-documentation_20260301121212001.pdf",
            ["workDocumentationFileName"] = "work-documentation-final.pdf",
        };

        var technicalPayload = new JsonObject
        {
            ["oldTechnologyPdfFileName"] = "old-tech-final.pdf",
        };

        var workDocumentationStoredPath = OrdersV2FileStorageRules.ResolveWorkDocumentationStoredPath(settlementPayload);
        var workDocumentationFileName = OrdersV2FileStorageRules.ResolveWorkDocumentationFileName(settlementPayload, workDocumentationStoredPath);
        var technicalFileName = OrdersV2FileStorageRules.ResolveTechnicalPdfFileName(
            technicalPayload,
            "oldTechnologyPdf",
            "C:/RemodulFiles/order-1/old-tech_20260301121212001.pdf");

        Assert.Equal("C:/RemodulFiles/order-1/work-documentation_20260301121212001.pdf", workDocumentationStoredPath);
        Assert.Equal("work-documentation-final.pdf", workDocumentationFileName);
        Assert.Equal("old-tech-final.pdf", technicalFileName);
    }

    [Fact]
    public void During_media_storage_subdirectory_uses_order_stage_object_and_shot_segments()
    {
        var subdirectory = OrdersV2FileStorageRules.ResolveForemanMediaStorageSubdirectory("during", "obj-501", "front");

        var normalized = subdirectory.Replace('\\', '/');
        Assert.Equal("foreman-media/02-during/obj-501/front", normalized);
    }
}
