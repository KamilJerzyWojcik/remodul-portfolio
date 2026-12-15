using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Orders.Infrastructure.Persistence;

namespace Remodul.Api.IntegrationTests;

// Integration coverage for foreman-authored inputs in the modernization
// protocol PDF source builder (task 14 / Slice 5 and marker regressions).
//
// The tests build a baseline order that has cleared the
// FOREMAN_AFTER_NOT_APPROVED gate, optionally append additional foreman
// history events (notes, missing-on-store, cancellation), then resolve
// OrdersModernizationProtocolPdfSourceBuilder from DI and inspect the
// resulting ModernizationProtocolPdfDocument.
//
// We bypass the PDF renderer on purpose - asserting on PDF bytes would
// require a parser and dwarf the actual contract being checked. The
// renderer is exercised by the existing lifecycle/revision tests.
public sealed partial class OrdersV2FlowTests
{
    private const string ForemanWorkerRole = "Pracownik";

    [Fact]
    public async Task Modernization_protocol_additional_information_contains_foreman_notes_in_chronological_order()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        var firstNoteAt = new DateTimeOffset(2026, 5, 26, 8, 15, 0, TimeSpan.Zero);
        var secondNoteAt = new DateTimeOffset(2026, 5, 26, 12, 40, 0, TimeSpan.Zero);
        await AppendForemanNote(orderId, secondNoteAt, "Lokal pozostawiony czysty", "info-note-2");
        await AppendForemanNote(orderId, firstNoteAt, "Brak pradu w piwnicy", "info-note-1");

        var additional = await BuildProtocolAdditionalInformation(orderId);

        var lines = SplitLines(additional);
        Assert.Equal(2, lines.Count);
        Assert.Equal("[26.05 10:15]: Brak pradu w piwnicy", lines[0]);
        Assert.Equal("[26.05 14:40]: Lokal pozostawiony czysty", lines[1]);
    }

    [Fact]
    public async Task Modernization_protocol_additional_information_contains_missing_on_store_lines()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        var occurredAt = new DateTimeOffset(2026, 5, 26, 9, 0, 0, TimeSpan.Zero);
        await AppendDuringObjectUpsertedMissingOnStore(orderId, occurredAt, "info-missing-1", "Agregat 1x");

        var additional = await BuildProtocolAdditionalInformation(orderId);

        Assert.Contains("[26.05 11:00]: obiekt 'Agregat 1x' — nie ma na sklepie", additional, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Modernization_protocol_additional_information_contains_cancelled_with_reason_lines()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        const string objectId = "info-cancel-1";
        var upsertedAt = new DateTimeOffset(2026, 5, 26, 8, 30, 0, TimeSpan.Zero);
        var cancelledAt = new DateTimeOffset(2026, 5, 26, 9, 5, 0, TimeSpan.Zero);
        await AppendDuringObjectUpserted(orderId, upsertedAt, objectId, "Rury miedziane", isMissingOnStore: false);
        await AppendDuringObjectCancelled(orderId, cancelledAt, objectId, "Dostęp zablokowany przez najemcę");

        var additional = await BuildProtocolAdditionalInformation(orderId);

        Assert.Contains(
            "[26.05 11:05]: obiekt 'Rury miedziane' — nie wykonano: Dostęp zablokowany przez najemcę",
            additional,
            StringComparison.Ordinal);
    }

    [Fact]
    public async Task Modernization_protocol_additional_information_ignores_specialist_additional_information_payload()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        // CreateRealtimeReadyOrder seeds TechnicalDataUpdated with
        // additionalInformation = "Na miejscu bedzie kierownik lokalu".
        // The protocol must NOT surface that string in the section.
        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        var additional = await BuildProtocolAdditionalInformation(orderId);

        Assert.DoesNotContain("kierownik lokalu", additional, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Na miejscu", additional, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Modernization_protocol_additional_information_is_empty_when_no_foreman_inputs()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        var additional = await BuildProtocolAdditionalInformation(orderId);

        Assert.Equal(string.Empty, additional);
    }

    [Fact]
    public async Task Modernization_protocol_catalog_markers_include_foreman_only_during_objects()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        using var specialistClient = await Login(seeded.SpecialistLogin, "HASLO2");
        using var coordinatorClient = await Login(seeded.CoordinatorLogin, "HASLO4");

        var orderId = await CreateOrderWithApprovedAfterDecision(seeded, specialistClient, coordinatorClient);

        await AppendWarehouseDeliveryObject(orderId, "Roller grill", transportToWarehouse: true);
        await AppendDuringObjectUpserted(
            orderId,
            new DateTimeOffset(2026, 5, 26, 8, 30, 0, TimeSpan.Zero),
            "foreman-regular-klimatyzacja",
            "Klimatyzacja",
            isMissingOnStore: false);
        await AppendDuringObjectUpsertedMissingOnStore(
            orderId,
            new DateTimeOffset(2026, 5, 26, 8, 45, 0, TimeSpan.Zero),
            "foreman-missing-mikrofalowka",
            "Mikrofalówka");
        await AppendDuringObjectUpserted(
            orderId,
            new DateTimeOffset(2026, 5, 26, 9, 0, 0, TimeSpan.Zero),
            "foreman-cancelled-piec",
            "Piec",
            isMissingOnStore: false);
        await AppendDuringObjectCancelled(
            orderId,
            new DateTimeOffset(2026, 5, 26, 9, 5, 0, TimeSpan.Zero),
            "foreman-cancelled-piec",
            "Brak dostępu do lokalu");

        var document = await BuildProtocolDocument(orderId);

        var klimatyzacja = document.CatalogItems.Single(item => item.Name == "Klimatyzacja");
        Assert.Equal(ModernizationProtocolMarker.PerformedOnSite, klimatyzacja.Marker);
        Assert.Null(klimatyzacja.Quantity);

        var mikrofalowka = document.CatalogItems.Single(item => item.Name == "Mikrofalówka");
        Assert.Equal(ModernizationProtocolMarker.NotOnSite, mikrofalowka.Marker);
        Assert.Null(mikrofalowka.Quantity);

        var piec = document.CatalogItems.Single(item => item.Name == "Piec");
        Assert.Equal(ModernizationProtocolMarker.NotPerformed, piec.Marker);
        Assert.Null(piec.Quantity);

        var rollerGrill = document.CatalogItems.Single(item => item.Name == "Roller grill");
        Assert.Equal(ModernizationProtocolMarker.TransportToWarehouse, rollerGrill.Marker);
        Assert.Equal(1, rollerGrill.Quantity);

        var lodowka = document.CatalogItems.Single(item => item.Name == "Lodówka na alkohol");
        Assert.Equal(ModernizationProtocolMarker.Stays, lodowka.Marker);
    }

    private async Task<string> BuildProtocolAdditionalInformation(Guid orderId)
        => (await BuildProtocolDocument(orderId)).AdditionalInformation;

    private async Task<ModernizationProtocolPdfDocument> BuildProtocolDocument(Guid orderId)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var builder = scope.ServiceProvider.GetRequiredService<OrdersModernizationProtocolPdfSourceBuilder>();
        var order = await db.Set<OrderV2OrderEntity>().AsNoTracking().SingleAsync(x => x.Id == orderId);
        return await builder.Build(order, DateTimeOffset.UtcNow, default);
    }

    private async Task AppendForemanNote(Guid orderId, DateTimeOffset occurredAt, string body, string mutationId)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = occurredAt,
            EventType = "ForemanAdditionalNoteAdded",
            ActorRole = ForemanWorkerRole,
            ActorAccountId = null,
            PayloadJson = JsonSerializer.Serialize(new
            {
                body,
                mutationId,
            }),
        });
        await db.SaveChangesAsync();
    }

    private async Task AppendDuringObjectUpserted(
        Guid orderId,
        DateTimeOffset occurredAt,
        string objectId,
        string name,
        bool isMissingOnStore)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = occurredAt,
            EventType = "ForemanDuringObjectUpserted",
            ActorRole = ForemanWorkerRole,
            ActorAccountId = null,
            PayloadJson = JsonSerializer.Serialize(new
            {
                objectId,
                name,
                isMissingOnStore,
                isClientWarehouse = false,
                mutationId = $"upsert-{objectId}",
            }),
        });
        await db.SaveChangesAsync();
    }

    private async Task AppendWarehouseDeliveryObject(Guid orderId, string name, bool transportToWarehouse)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        var order = await db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleAsync(x => x.Id == orderId);
        var nextSequence = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .Where(x => x.OrderId == orderId)
            .Select(x => (int?)x.Sequence)
            .MaxAsync() ?? 0;

        db.Set<OrderV2WarehouseDeliveryObjectEntity>().Add(new OrderV2WarehouseDeliveryObjectEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            ContractorAccountId = order.ContractorAccountId,
            Name = name,
            Tag = transportToWarehouse ? "Magazyn klienta" : "Utylizacja",
            Status = transportToWarehouse ? "Do wysyłki (magazyn klienta)" : "Do utylizacji",
            TransportToWarehouse = transportToWarehouse,
            Sequence = nextSequence + 1,
            CreatedAt = new DateTimeOffset(2026, 5, 26, 8, 0, 0, TimeSpan.Zero),
            CreatedByRole = "specialist",
        });
        await db.SaveChangesAsync();
    }

    private Task AppendDuringObjectUpsertedMissingOnStore(
        Guid orderId,
        DateTimeOffset occurredAt,
        string objectId,
        string name)
        => AppendDuringObjectUpserted(orderId, occurredAt, objectId, name, isMissingOnStore: true);

    private async Task AppendDuringObjectCancelled(
        Guid orderId,
        DateTimeOffset occurredAt,
        string objectId,
        string reason)
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        AddHistoryEntryWithPayloadMetadata(db, new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = occurredAt,
            EventType = "ForemanDuringObjectCancelled",
            ActorRole = ForemanWorkerRole,
            ActorAccountId = null,
            PayloadJson = JsonSerializer.Serialize(new
            {
                objectId,
                reason,
                mutationId = $"cancel-{objectId}",
            }),
        });
        await db.SaveChangesAsync();
    }

    private static IReadOnlyList<string> SplitLines(string additionalInformation)
        => additionalInformation
            .Split('\n', StringSplitOptions.None)
            .Where(line => !string.IsNullOrWhiteSpace(line))
            .ToList();
}
