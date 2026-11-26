import type { Order, OrderStatus } from '../types/campus';

export interface OrderStatusToast {
  id: string;
  orderId: string;
  orderNumber: string;
  outletName: string;
  studentName: string;
  previousStatus: OrderStatus;
  newStatus: 'Vendor Confirmed' | 'Ready for Pickup';
  title: string;
  message: string;
  createdAtMs: number;
}

/**
 * Detects transitions from Pending -> Confirmed or any non-Ready -> Ready for Pickup
 * so students receive immediate in-app toast alerts.
 */
export function detectStatusChangeToasts(
  prevStatuses: Map<string, OrderStatus>,
  nextOrders: Order[],
  activeStudentName?: string,
  nowMs: number = Date.now()
): OrderStatusToast[] {
  const alerts: OrderStatusToast[] = [];

  for (const order of nextOrders) {
    if (activeStudentName && order.studentName !== activeStudentName) {
      continue;
    }

    const prevStatus = prevStatuses.get(order.id);
    if (!prevStatus || prevStatus === order.status) {
      continue;
    }

    if (
      prevStatus === 'Pending Vendor Confirmation' &&
      order.status === 'Vendor Confirmed'
    ) {
      alerts.push({
        id: `toast-${order.id}-confirmed-${nowMs}`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        outletName: order.outletName,
        studentName: order.studentName,
        previousStatus: prevStatus,
        newStatus: 'Vendor Confirmed',
        title: `Order #${order.orderNumber} Confirmed`,
        message: `${order.outletName} accepted your pre-order (${order.estimatedPickupLabel}).`,
        createdAtMs: nowMs,
      });
    } else if (
      order.status === 'Ready for Pickup' &&
      (prevStatus === 'Pending Vendor Confirmation' ||
        prevStatus === 'Vendor Confirmed' ||
        prevStatus === 'Preparing')
    ) {
      alerts.push({
        id: `toast-${order.id}-ready-${nowMs}`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        outletName: order.outletName,
        studentName: order.studentName,
        previousStatus: prevStatus,
        newStatus: 'Ready for Pickup',
        title: `Order #${order.orderNumber} Ready for Pickup!`,
        message: `Head to ${order.outletName} counter now to collect your food.`,
        createdAtMs: nowMs,
      });
    }
  }

  return alerts;
}
