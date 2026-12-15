namespace Remodul.Orders.Domain.Workflow;

public static class OrdersWorkflowRules
{
    public static string? NormalizeFormStage(string stage)
        => OrderFormStageMapper.TryParse(stage, out var parsed)
            ? OrderFormStageMapper.ToWire(parsed)
            : null;

    public static bool HasTransitionPermission(string ordersRole, string action)
    {
        if (!OrdersRoleMapper.TryParse(ordersRole, out var role))
            return false;

        if (!OrderTransitionActionMapper.TryParse(action, out var parsedAction))
            return false;

        return HasTransitionPermission(role, parsedAction);
    }

    public static bool CanTransition(string status, string action)
    {
        if (!OrderStatusMapper.TryParse(status, out var parsedStatus))
            return false;

        if (!OrderTransitionActionMapper.TryParse(action, out var parsedAction))
            return false;

        return CanTransition(parsedStatus, parsedAction);
    }

    public static int GetMissingFieldsCount(string businessStatus, string formStage)
    {
        if (!OrderStatusMapper.TryParse(businessStatus, out var status) || status != OrderStatus.DoUzupelnienia)
            return 0;

        if (!OrderFormStageMapper.TryParse(formStage, out var stage))
            return 4;

        return stage == OrderFormStage.ZbieranieInformacji ? 0 : 4;
    }

    public static bool ComputeRequiresAction(string ordersRole, string businessStatus, string? crewStatus)
    {
        if (!OrdersRoleMapper.TryParse(ordersRole, out var role))
            return false;

        if (!OrderStatusMapper.TryParse(businessStatus, out var status))
            return false;

        OrderCrewStatus? parsedCrewStatus = null;
        if (OrderCrewStatusMapper.TryParse(crewStatus, out var crew))
            parsedCrewStatus = crew;

        return ComputeRequiresAction(role, status, parsedCrewStatus);
    }

    public static bool HasTransitionPermission(OrdersRole role, OrderTransitionAction action)
        => action switch
        {
            OrderTransitionAction.SubmitMinimumData => role == OrdersRole.Specjalista,
            OrderTransitionAction.CompleteTechnicalDataBefore72h => role == OrdersRole.Specjalista,
            OrderTransitionAction.ApplyPenalty72h => role is OrdersRole.Specjalista or OrdersRole.Koordynator,
            OrderTransitionAction.StartExecution => role is OrdersRole.Koordynator or OrdersRole.Podwykonawca or OrdersRole.Pracownik,
            OrderTransitionAction.MarkExecutionDone => role == OrdersRole.Koordynator,
            OrderTransitionAction.MarkInvoiceIssued => role == OrdersRole.Koordynator,
            OrderTransitionAction.CloseOrder => role == OrdersRole.Koordynator,
            OrderTransitionAction.CancelOrder => role is OrdersRole.Specjalista or OrdersRole.Koordynator,
            _ => false,
        };

    public static bool CanTransition(OrderStatus status, OrderTransitionAction action)
        => action switch
        {
            OrderTransitionAction.SubmitMinimumData => status is OrderStatus.Draft or OrderStatus.DoUzupelnienia,
            OrderTransitionAction.CompleteTechnicalDataBefore72h => status is OrderStatus.DoUzupelnienia or OrderStatus.Gotowe72h,
            OrderTransitionAction.ApplyPenalty72h => status == OrderStatus.DoUzupelnienia,
            OrderTransitionAction.StartExecution => status == OrderStatus.Gotowe72h,
            OrderTransitionAction.MarkExecutionDone => status == OrderStatus.WRealizacji,
            OrderTransitionAction.MarkInvoiceIssued => status == OrderStatus.WystawianieFaktury,
            OrderTransitionAction.CloseOrder => status == OrderStatus.FakturaWystawiona,
            OrderTransitionAction.CancelOrder => status is OrderStatus.Draft
                or OrderStatus.DoUzupelnienia
                or OrderStatus.Gotowe72h
                or OrderStatus.Kara72h
                or OrderStatus.WRealizacji
                or OrderStatus.WystawianieFaktury,
            _ => false,
        };

    public static bool ComputeRequiresAction(OrdersRole role, OrderStatus businessStatus, OrderCrewStatus? crewStatus)
        => role switch
        {
            OrdersRole.Specjalista or OrdersRole.Klient or OrdersRole.Partner => IsSpecialistLikeActionStatus(businessStatus),
            OrdersRole.Koordynator or OrdersRole.Wykonawca => IsCoordinatorLikeActionStatus(businessStatus),
            OrdersRole.Podwykonawca or OrdersRole.Pracownik => crewStatus == OrderCrewStatus.Pending,
            _ => false,
        };

    private static bool IsSpecialistLikeActionStatus(OrderStatus status)
        => status is OrderStatus.Draft or OrderStatus.DoUzupelnienia or OrderStatus.Gotowe72h or OrderStatus.Kara72h;

    private static bool IsCoordinatorLikeActionStatus(OrderStatus status)
        => status is OrderStatus.DoUzupelnienia
            or OrderStatus.Gotowe72h
            or OrderStatus.WRealizacji
            or OrderStatus.WystawianieFaktury
            or OrderStatus.FakturaWystawiona;
}
