using System.Text.Json.Nodes;

namespace Remodul.Api.UnitTests;

public sealed class OrdersV2PayloadRulesTests
{
    [Fact]
    public void Parse_payload_returns_null_for_invalid_json()
    {
        var parsed = OrdersV2PayloadRules.ParsePayload("{invalid");

        Assert.Null(parsed);
    }

    [Fact]
    public void Read_payload_values_handle_missing_and_invalid_shapes()
    {
        var payload = new JsonObject
        {
            ["id"] = Guid.NewGuid().ToString(),
            ["ids"] = new JsonArray("bad-guid", Guid.NewGuid().ToString()),
            ["names"] = new JsonArray("Ala", "", "  Ola  "),
            ["flagTrue"] = true,
            ["flagFalse"] = false,
            ["empty"] = null,
        };

        var id = OrdersV2PayloadRules.ReadPayloadGuid(payload, "id");
        var ids = OrdersV2PayloadRules.ReadPayloadGuidList(payload, "ids");
        var names = OrdersV2PayloadRules.ReadPayloadStringList(payload, "names");
        var flagTrue = OrdersV2PayloadRules.ReadPayloadBool(payload, "flagTrue");
        var flagFalse = OrdersV2PayloadRules.ReadPayloadBool(payload, "flagFalse");
        var flagMissing = OrdersV2PayloadRules.ReadPayloadBool(payload, "missingFlag");
        var missing = OrdersV2PayloadRules.ReadPayloadString(payload, "missing");

        Assert.True(id.HasValue);
        Assert.Single(ids);
        Assert.Equal(["Ala", "Ola"], names);
        Assert.True(flagTrue);
        Assert.False(flagFalse);
        Assert.False(flagMissing);
        Assert.Equal(string.Empty, missing);
    }

    [Fact]
    public void Technical_completeness_rule_requires_all_required_fields()
    {
        var requiredFields = new[]
        {
            "keysLocation",
            "oldTechnologyPdf",
            "newTechnologyPdf",
        };

        var completePayload = new JsonObject
        {
            ["keysLocation"] = "U ochrony",
            ["oldTechnologyPdf"] = "old.pdf",
            ["newTechnologyPdf"] = "new.pdf",
        };

        var incompletePayload = new JsonObject
        {
            ["keysLocation"] = "U ochrony",
            ["oldTechnologyPdf"] = "old.pdf",
        };

        Assert.True(OrdersV2PayloadRules.HasCompleteTechnicalData(completePayload, requiredFields));
        Assert.False(OrdersV2PayloadRules.HasCompleteTechnicalData(incompletePayload, requiredFields));
        Assert.False(OrdersV2PayloadRules.HasCompleteTechnicalData(null, requiredFields));
    }

    [Fact]
    public void Technical_completeness_rule_allows_empty_warehouse_transport_notes_when_warehouseman_is_selected()
    {
        var payload = new JsonObject
        {
            ["activityDescription"] = "Likwidacja",
            ["keysLocation"] = "U ochrony",
            ["oldTechnologyPdf"] = "https://example.test/old.pdf",
            ["newTechnologyPdf"] = "https://example.test/new.pdf",
            ["workGuidelines"] = "Maska FFP2",
            ["copperInstallationScope"] = "Pion A",
            ["crewWorkLimitations"] = "Winda tylko do 15:00",
            ["warehouseTransportRequired"] = true,
            ["itemsToWarehouse"] = string.Empty,
            ["warehousemanId"] = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa").ToString(),
        };

        Assert.True(OrdersV2PayloadRules.HasCompleteTechnicalData(payload, OrdersV2PayloadRules.DefaultTechnicalDataRequiredFields));

        payload["warehousemanId"] = string.Empty;
        Assert.False(OrdersV2PayloadRules.HasCompleteTechnicalData(payload, OrdersV2PayloadRules.DefaultTechnicalDataRequiredFields));
    }

    [Fact]
    public void Technical_completeness_rule_rejects_zero_width_only_values()
    {
        var requiredFields = new[]
        {
            "keysLocation",
            "crewWorkLimitations",
            "itemsToTake",
        };

        var payload = new JsonObject
        {
            ["keysLocation"] = "\u200B",
            ["crewWorkLimitations"] = "\u200B\u200B",
            ["itemsToTake"] = "\uFEFF",
        };

        Assert.False(OrdersV2PayloadRules.HasCompleteTechnicalData(payload, requiredFields));
    }

    [Fact]
    public void Technical_completeness_rule_rejects_unicode_format_only_values()
    {
        var requiredFields = new[]
        {
            "keysLocation",
            "crewWorkLimitations",
            "itemsToTake",
        };

        var payload = new JsonObject
        {
            ["keysLocation"] = "\u200E",
            ["crewWorkLimitations"] = "\u200F",
            ["itemsToTake"] = "\u00AD",
        };

        Assert.False(OrdersV2PayloadRules.HasCompleteTechnicalData(payload, requiredFields));
    }

    [Fact]
    public void Coordinator_completeness_rule_respects_delegation_behavior()
    {
        var payload = new JsonObject
        {
            ["estimatedAmount"] = "2500",
            ["foremanWorkerId"] = Guid.NewGuid().ToString(),
            ["workerIds"] = new JsonArray(),
        };

        var foremanId = OrdersV2PayloadRules.ReadPayloadGuid(payload, "foremanWorkerId");
        Assert.True(foremanId.HasValue);

        payload["workerIds"] = new JsonArray(foremanId.Value.ToString());

        Assert.True(OrdersV2PayloadRules.HasCompleteCoordinatorData(payload, hasDelegation: false));
        Assert.True(OrdersV2PayloadRules.HasCompleteCoordinatorData(payload, hasDelegation: true));

        payload["estimatedAmount"] = "";
        Assert.False(OrdersV2PayloadRules.HasCompleteCoordinatorData(payload, hasDelegation: true));
    }
}
