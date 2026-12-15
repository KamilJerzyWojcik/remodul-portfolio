namespace Remodul.Api.UnitTests;

public sealed class OrdersV2ValidationRulesTests
{
    [Fact]
    public void Subcontractor_validation_requires_all_fields()
    {
        var errors = OrdersV2ValidationRules.ValidateSubcontractorRequest("", null, "", null);

        Assert.Contains(errors, x => x.Field == "firstName");
        Assert.Contains(errors, x => x.Field == "lastName");
        Assert.Contains(errors, x => x.Field == "phone");
        Assert.Contains(errors, x => x.Field == "email");
    }

    [Fact]
    public void Worker_validation_requires_all_fields()
    {
        var errors = OrdersV2ValidationRules.ValidateWorkerRequest(null, "", null, "");

        Assert.Contains(errors, x => x.Field == "firstName");
        Assert.Contains(errors, x => x.Field == "lastName");
        Assert.Contains(errors, x => x.Field == "phone");
        Assert.Contains(errors, x => x.Field == "email");
    }

    [Fact]
    public void Partner_validation_can_optionally_require_password()
    {
        var withRequiredPassword = OrdersV2ValidationRules.ValidatePartnerRequest("A", "B", "+48", "a@b.c", null, passwordRequired: true);
        var withoutRequiredPassword = OrdersV2ValidationRules.ValidatePartnerRequest("A", "B", "+48", "a@b.c", null, passwordRequired: false);

        Assert.Contains(withRequiredPassword, x => x.Field == "password");
        Assert.DoesNotContain(withoutRequiredPassword, x => x.Field == "password");
    }

    [Fact]
    public void Managed_user_validation_requires_contact_fields()
    {
        var errors = OrdersV2ValidationRules.ValidateManagedUserRequest("", null, "bad phone", "bad login");

        Assert.Contains(errors, x => x.Field == "firstName");
        Assert.Contains(errors, x => x.Field == "lastName");
        Assert.Contains(errors, x => x.Field == "phone");
        Assert.Contains(errors, x => x.Field == "email");
    }
}
