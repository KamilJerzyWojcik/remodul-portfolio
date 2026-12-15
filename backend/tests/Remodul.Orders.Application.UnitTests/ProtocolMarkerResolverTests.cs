using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;

namespace Remodul.Orders.Application.UnitTests;

public sealed class ProtocolMarkerResolverTests
{
    private static readonly IReadOnlyList<string> Catalog =
    [
        "Klimatyzacja",
        "Agregat chłodniczy",
        "Roller grill",
        "Mikrofalówka",
    ];

    [Fact]
    public void Object_not_in_delivery_list_gets_stays_marker()
    {
        var rows = ProtocolMarkerResolver.Resolve(Catalog, []);

        Assert.All(rows, row =>
        {
            Assert.Equal(ModernizationProtocolMarker.Stays, row.Marker);
            Assert.Null(row.Quantity);
        });
    }

    [Fact]
    public void Object_with_transport_flag_gets_t_marker_with_quantity()
    {
        var delivery = new List<ProtocolDeliveryObjectInput>
        {
            Delivery("Klimatyzacja", transportToWarehouse: true),
            Delivery("Klimatyzacja", transportToWarehouse: true),
        };

        var rows = ProtocolMarkerResolver.Resolve(Catalog, delivery);

        var klimatyzacja = rows.Single(r => r.Name == "Klimatyzacja");
        Assert.Equal(ModernizationProtocolMarker.TransportToWarehouse, klimatyzacja.Marker);
        Assert.Equal(2, klimatyzacja.Quantity);
    }

    [Fact]
    public void Object_without_transport_flag_gets_v_marker()
    {
        var delivery = new List<ProtocolDeliveryObjectInput>
        {
            Delivery("Roller grill", transportToWarehouse: false),
        };

        var rows = ProtocolMarkerResolver.Resolve(Catalog, delivery);

        var rollerGrill = rows.Single(r => r.Name == "Roller grill");
        Assert.Equal(ModernizationProtocolMarker.PerformedOnSite, rollerGrill.Marker);
        Assert.Null(rollerGrill.Quantity);
    }

    [Fact]
    public void Missing_on_store_overrides_transport_to_x_marker()
    {
        var delivery = new List<ProtocolDeliveryObjectInput>
        {
            Delivery("Mikrofalówka", transportToWarehouse: true, isMissingOnStore: true),
        };

        var rows = ProtocolMarkerResolver.Resolve(Catalog, delivery);

        var mikrofala = rows.Single(r => r.Name == "Mikrofalówka");
        Assert.Equal(ModernizationProtocolMarker.NotOnSite, mikrofala.Marker);
        Assert.Null(mikrofala.Quantity);
    }

    [Fact]
    public void Mixed_transport_and_missing_uses_missing_marker_for_safety()
    {
        // If foreman flagged any unit of this object as missing, the
        // protocol shows [X] for the whole entry — the safer signal.
        var delivery = new List<ProtocolDeliveryObjectInput>
        {
            Delivery("Agregat chłodniczy", transportToWarehouse: true),
            Delivery("Agregat chłodniczy", transportToWarehouse: true, isMissingOnStore: true),
        };

        var rows = ProtocolMarkerResolver.Resolve(Catalog, delivery);

        var agregat = rows.Single(r => r.Name == "Agregat chłodniczy");
        Assert.Equal(ModernizationProtocolMarker.NotOnSite, agregat.Marker);
        Assert.Null(agregat.Quantity);
    }

    [Fact]
    public void Name_match_is_case_insensitive_and_trim_resistant()
    {
        var delivery = new List<ProtocolDeliveryObjectInput>
        {
            Delivery("  klimatyzacja  ", transportToWarehouse: true),
        };

        var rows = ProtocolMarkerResolver.Resolve(Catalog, delivery);

        var klimatyzacja = rows.Single(r => r.Name == "Klimatyzacja");
        Assert.Equal(ModernizationProtocolMarker.TransportToWarehouse, klimatyzacja.Marker);
        Assert.Equal(1, klimatyzacja.Quantity);
    }

    [Fact]
    public void Catalog_order_is_preserved_in_output()
    {
        var rows = ProtocolMarkerResolver.Resolve(Catalog, []);

        Assert.Equal(Catalog.Count, rows.Count);
        for (var i = 0; i < Catalog.Count; i++)
            Assert.Equal(Catalog[i], rows[i].Name);
    }

    [Fact]
    public void Custom_delivery_objects_are_appended_after_catalog_rows()
    {
        var delivery = new List<ProtocolDeliveryObjectInput>
        {
            Delivery("Nietypowy regał klienta", transportToWarehouse: false),
        };

        var rows = ProtocolMarkerResolver.Resolve(Catalog, delivery);

        Assert.Equal(Catalog.Count + 1, rows.Count);
        Assert.Equal(Catalog, rows.Take(Catalog.Count).Select(row => row.Name));
        var custom = rows.Last();
        Assert.Equal("Nietypowy regał klienta", custom.Name);
        Assert.Equal(ModernizationProtocolMarker.PerformedOnSite, custom.Marker);
        Assert.Null(custom.Quantity);
    }

    [Fact]
    public void Quantity_suffix_names_are_grouped_by_catalog_base_name()
    {
        var delivery = new List<ProtocolDeliveryObjectInput>
        {
            Delivery("Roller grill 1/2", transportToWarehouse: false),
            Delivery("Roller grill 2/2", transportToWarehouse: false),
        };

        var rows = ProtocolMarkerResolver.Resolve(Catalog, delivery);

        var rollerGrill = rows.Single(row => row.Name == "Roller grill");
        Assert.Equal(ModernizationProtocolMarker.PerformedOnSite, rollerGrill.Marker);
        Assert.Equal(2, rollerGrill.Quantity);
        Assert.DoesNotContain(rows, row => row.Name == "Roller grill 1/2");
        Assert.DoesNotContain(rows, row => row.Name == "Roller grill 2/2");
    }

    [Fact]
    public void Performed_on_site_duplicates_show_v_marker_with_quantity()
    {
        var delivery = new List<ProtocolDeliveryObjectInput>
        {
            Delivery("Klimatyzacja", transportToWarehouse: false),
            Delivery("Klimatyzacja", transportToWarehouse: false),
        };

        var rows = ProtocolMarkerResolver.Resolve(Catalog, delivery);

        var klimatyzacja = rows.Single(row => row.Name == "Klimatyzacja");
        Assert.Equal(ModernizationProtocolMarker.PerformedOnSite, klimatyzacja.Marker);
        Assert.Equal(2, klimatyzacja.Quantity);
    }

    [Fact]
    public void Cancelled_object_uses_not_performed_marker()
    {
        var delivery = new List<ProtocolDeliveryObjectInput>
        {
            Delivery(
                "Klimatyzacja",
                transportToWarehouse: true,
                isMissingOnStore: true,
                isCancelled: true),
        };

        var rows = ProtocolMarkerResolver.Resolve(Catalog, delivery);

        var klimatyzacja = rows.Single(row => row.Name == "Klimatyzacja");
        Assert.Equal(ModernizationProtocolMarker.NotPerformed, klimatyzacja.Marker);
        Assert.Null(klimatyzacja.Quantity);
    }

    private static ProtocolDeliveryObjectInput Delivery(
        string name,
        bool transportToWarehouse,
        bool isMissingOnStore = false,
        bool isCancelled = false)
        => new(
            name,
            TransportToWarehouse: transportToWarehouse,
            IsMissingOnStore: isMissingOnStore,
            IsCancelled: isCancelled);
}
