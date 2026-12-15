namespace Remodul.Orders.Api.Contracts.OrdersV2;

public sealed record CreateOrderV2PartnerRequest(string FirstName, string LastName, string Phone, string Email, string? Password = null);
public sealed record UpdateOrderV2PartnerRequest(string FirstName, string LastName, string Phone, string Email);
public sealed record CreateOrderV2WarehousemanRequest(string FirstName, string LastName, string Phone, string Email, string? Password = null);
public sealed record UpdateOrderV2WarehousemanRequest(string FirstName, string LastName, string Phone, string Email);
public sealed record CreateOrderV2ManagedUserRequest(string FirstName, string LastName, string Phone, string Email, string? Password = null);
public sealed record UpdateOrderV2ManagedUserRequest(string FirstName, string LastName, string Phone, string Email);
public sealed record CreateOrderV2SubcontractorRequest(string FirstName, string LastName, string Phone, string Email, string? Password = null);
public sealed record UpdateOrderV2SubcontractorRequest(string FirstName, string LastName, string Phone, string Email);
public sealed record CreateOrderV2WorkerRequest(string FirstName, string LastName, string Phone, string Email);
public sealed record UpdateOrderV2WorkerRequest(string FirstName, string LastName, string Phone, string Email);
