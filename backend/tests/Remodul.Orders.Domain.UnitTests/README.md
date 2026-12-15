# Remodul.Orders.Domain.UnitTests

Ten projekt trzyma specyfikacje biznesowe dla `Remodul.Orders.Domain`.

Specyfikacje workflow i kalendarza uruchamiaja scenariusze bezposrednio na:
- `Remodul.Orders.Domain.Workflow.OrdersWorkflowRules`
- `Remodul.Orders.Domain.Calendar.OrdersCalendarRules`

Testy pozostaja niezalezne od `Remodul.Api` i pilnuja parytetu reguł domenowych po refaktorze.
