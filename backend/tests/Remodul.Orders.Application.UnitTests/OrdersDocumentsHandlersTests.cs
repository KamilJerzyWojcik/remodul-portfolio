using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UnitTests;

public sealed class OrdersDocumentsHandlersTests
{
    private static readonly OrdersActorContext TestActor = new(Guid.NewGuid(), OrdersRole.Klient, Guid.NewGuid());

    [Fact]
    public async Task UploadTechnicalPdf_handler_normalizes_technology()
    {
        var commandPort = new FakeCommandPort();
        var sut = new UploadTechnicalPdfCommandHandler(commandPort);
        var upload = OrdersDocumentUpload.Empty;

        await sut.Handle(new UploadTechnicalPdfCommand(Guid.NewGuid(), " old ", upload, TestActor), CancellationToken.None);

        Assert.Equal("UploadTechnicalPdf", commandPort.LastCall);
        Assert.Equal("old", commandPort.LastTechnology);
        Assert.Equal(TestActor, commandPort.LastActor);
    }

    private sealed class FakeCommandPort : IWorkDocumentationCommandPort, ITechnicalDocumentsCommandPort
    {
        public OrdersUseCaseResult NextResult { get; set; } = new OrdersUseCaseResult.Success(new { ok = true });
        public string? LastCall { get; private set; }
        public Guid? LastOrderId { get; private set; }
        public string? LastTechnology { get; private set; }
        public string? LastReviewNote { get; private set; }
        public Guid? LastAttachmentId { get; private set; }
        public OrdersActorContext? LastActor { get; private set; }

        public Task<OrdersUseCaseResult> UploadTechnicalPdf(Guid orderId, string technology, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UploadTechnicalPdf";
            LastOrderId = orderId;
            LastTechnology = technology;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UploadAggregatesLocationEvidence(Guid orderId, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UploadAggregatesLocationEvidence";
            LastOrderId = orderId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> DeleteAggregatesLocationEvidence(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DeleteAggregatesLocationEvidence";
            LastOrderId = orderId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> UploadAdditionalTechnicalAttachment(Guid orderId, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "UploadAdditionalTechnicalAttachment";
            LastOrderId = orderId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> DeleteAdditionalTechnicalAttachment(Guid orderId, Guid attachmentId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "DeleteAdditionalTechnicalAttachment";
            LastOrderId = orderId;
            LastAttachmentId = attachmentId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> GenerateWorkDocumentationPdf(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "GenerateWorkDocumentationPdf";
            LastOrderId = orderId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ApproveWorkDocumentation(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ApproveWorkDocumentation";
            LastOrderId = orderId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }

        public Task<OrdersUseCaseResult> ConfirmCoordinatorCroGas(Guid orderId, string quantityKg, OrdersDocumentUpload upload, OrdersActorContext actor, CancellationToken ct)
        {
            LastCall = "ConfirmCoordinatorCroGas";
            LastOrderId = orderId;
            LastActor = actor;
            return Task.FromResult(NextResult);
        }
    }
}
