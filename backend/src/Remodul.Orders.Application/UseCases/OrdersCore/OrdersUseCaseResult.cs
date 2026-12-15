namespace Remodul.Orders.Application.UseCases.OrdersCore;

public abstract record OrdersUseCaseResult
{
    private OrdersUseCaseResult() { }

    public sealed record Success(object? Output) : OrdersUseCaseResult;
    public sealed record Validation(object? Output) : OrdersUseCaseResult;
    public sealed record PayloadTooLarge(object? Output) : OrdersUseCaseResult;
    public sealed record Forbidden(object? Output) : OrdersUseCaseResult;
    public sealed record TenantScopeViolation(object? Output) : OrdersUseCaseResult;
    public sealed record NotFound(object? Output) : OrdersUseCaseResult;
    public sealed record Conflict(object? Output) : OrdersUseCaseResult;
    public sealed record Unknown(object? Output) : OrdersUseCaseResult;
}
