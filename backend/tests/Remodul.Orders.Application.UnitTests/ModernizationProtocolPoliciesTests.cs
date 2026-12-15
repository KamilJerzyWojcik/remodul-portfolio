using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;

namespace Remodul.Orders.Application.UnitTests;

public sealed class ModernizationProtocolPoliciesTests
{
    [Fact]
    public void Signed_upload_accepts_single_pdf()
    {
        var decision = ModernizationProtocolSignedUploadPolicy.Validate(new ModernizationProtocolSignedUploadInput(
            Files:
            [
                new ModernizationProtocolSignedUploadFile("signed.pdf", "application/pdf", 1024)
            ]));

        Assert.True(decision.Allowed);
        Assert.Equal(ModernizationProtocolSignedPackageKind.Pdf, decision.PackageKind);
    }

    [Fact]
    public void Signed_upload_accepts_photo_package()
    {
        var decision = ModernizationProtocolSignedUploadPolicy.Validate(new ModernizationProtocolSignedUploadInput(
            Files:
            [
                new ModernizationProtocolSignedUploadFile("page-1.jpg", "image/jpeg", 1024),
                new ModernizationProtocolSignedUploadFile("page-2.png", "image/png", 1024)
            ]));

        Assert.True(decision.Allowed);
        Assert.Equal(ModernizationProtocolSignedPackageKind.Photos, decision.PackageKind);
    }

    [Fact]
    public void Signed_upload_rejects_mixed_pdf_and_photo_batch()
    {
        var decision = ModernizationProtocolSignedUploadPolicy.Validate(new ModernizationProtocolSignedUploadInput(
            Files:
            [
                new ModernizationProtocolSignedUploadFile("signed.pdf", "application/pdf", 1024),
                new ModernizationProtocolSignedUploadFile("page-1.jpg", "image/jpeg", 1024)
            ]));

        Assert.False(decision.Allowed);
        Assert.Equal("VALIDATION_MODERNIZATION_PROTOCOL_BATCH_SHAPE", decision.Code);
        Assert.Equal("files", decision.Field);
    }

    [Fact]
    public void Signed_upload_rejects_more_than_fifty_photos()
    {
        var files = Enumerable.Range(1, 51)
            .Select(index => new ModernizationProtocolSignedUploadFile($"page-{index}.jpg", "image/jpeg", 1024))
            .ToArray();

        var decision = ModernizationProtocolSignedUploadPolicy.Validate(new ModernizationProtocolSignedUploadInput(files));

        Assert.False(decision.Allowed);
        Assert.Equal("VALIDATION_FILE_COUNT", decision.Code);
    }

    [Fact]
    public void Signed_upload_rejects_invalid_photo_content_type()
    {
        var decision = ModernizationProtocolSignedUploadPolicy.Validate(new ModernizationProtocolSignedUploadInput(
            Files:
            [
                new ModernizationProtocolSignedUploadFile("page-1.jpg", "text/plain", 1024)
            ]));

        Assert.False(decision.Allowed);
        Assert.Equal("VALIDATION_FILE_FORMAT", decision.Code);
    }
}
