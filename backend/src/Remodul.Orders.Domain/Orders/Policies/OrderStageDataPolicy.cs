using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Domain.Orders.Policies;

public static class OrderStageDataPolicy
{
    public static bool TryNormalize(string stage, out OrderFormStage normalizedStage)
        => OrderFormStageMapper.TryParse(stage, out normalizedStage);

    public static bool CanEditStage(OrdersRole role, OrderFormStage stage)
        => stage switch
        {
            OrderFormStage.Inicjalizacja => role == OrdersRole.Specjalista,
            OrderFormStage.ZbieranieInformacji => role is OrdersRole.Specjalista or OrdersRole.Koordynator,
            OrderFormStage.WRealizacji => role == OrdersRole.Koordynator,
            OrderFormStage.WystawianieFaktury => role == OrdersRole.Koordynator,
            _ => false,
        };

    public static IReadOnlyList<string> GetRequiredFields(OrderFormStage stage)
        => stage switch
        {
            OrderFormStage.Inicjalizacja => ["location", "specialistContact", "partnerId", "sapNumber", "executionDate"],
            OrderFormStage.WRealizacji => ["workDocumentationPdf"],
            OrderFormStage.WystawianieFaktury => ["invoiceIssued"],
            _ => [],
        };
}
