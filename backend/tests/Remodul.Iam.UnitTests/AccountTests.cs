using Remodul.Iam.Domain;

namespace Remodul.Iam.UnitTests;

public sealed class AccountTests
{
    [Fact]
    public void CanLogin_returns_true_only_for_active_accounts()
    {
        var active = new Account(
            id: Guid.NewGuid(),
            companyName: "Company",
            login: "login",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: "hash");

        var deactivated = new Account(
            id: Guid.NewGuid(),
            companyName: "Company",
            login: "login2",
            role: AccountRole.Client,
            status: AccountStatus.Deactivated,
            passwordHash: "hash");

        Assert.True(active.CanLogin());
        Assert.False(deactivated.CanLogin());
    }

    [Fact]
    public void Deactivate_sets_status_to_deactivated()
    {
        var account = new Account(
            id: Guid.NewGuid(),
            companyName: "Company",
            login: "login",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: "hash");

        account.Deactivate();

        Assert.Equal(AccountStatus.Deactivated, account.Status);
        Assert.False(account.CanLogin());
    }

    [Fact]
    public void ResetPassword_updates_password_hash()
    {
        var account = new Account(
            id: Guid.NewGuid(),
            companyName: "Company",
            login: "login",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: "hash1");

        account.ResetPassword("hash2");

        Assert.Equal("hash2", account.PasswordHash);
    }

    [Fact]
    public void ResetPassword_throws_for_empty_hash()
    {
        var account = new Account(
            id: Guid.NewGuid(),
            companyName: "Company",
            login: "login",
            role: AccountRole.Client,
            status: AccountStatus.Active,
            passwordHash: "hash1");

        Assert.Throws<ArgumentException>(() => account.ResetPassword(""));
    }
}

