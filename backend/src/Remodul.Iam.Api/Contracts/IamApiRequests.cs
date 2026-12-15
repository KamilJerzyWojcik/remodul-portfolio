namespace Remodul.Iam.Api.Contracts;

public sealed record LoginRequest(string Login, string Password);
public sealed record CreateAccountRequest(string Role, string CompanyName, string Login);
public sealed record UpdateContractorCompanyProfileRequest(string CompanyName);
