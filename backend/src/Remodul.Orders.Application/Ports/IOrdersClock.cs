namespace Remodul.Orders.Application.Ports;

public interface IOrdersClock
{
    DateOnly GetToday();
}
