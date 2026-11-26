import type { CartItem, MenuItem, Order, Outlet } from '../types/campus';
import { computeCapacitySummary, countActiveOnlineOrders } from './capacityEngine';

export interface FavoriteOrderItemSummary {
  menuItemId: string;
  name: string;
  outletId: string;
  outletName: string;
  orderCount: number;
  totalQuantity: number;
  lastPriceInr: number;
  currentlyAvailable: boolean;
}

export interface ReorderBuildResult {
  ok: boolean;
  outletId: string;
  outletName: string;
  cartItems: CartItem[];
  skippedItems: string[];
  message: string;
}

const STORAGE_KEY = 'campusbite_demo_state_v2';

/**
 * Reads completed orders from localStorage when available, or filters the provided orders list.
 */
export function getCompletedOrdersFromStorage(
  fallbackOrders: Order[],
  studentName?: string
): Order[] {
  let sourceOrders = fallbackOrders;

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { orders?: Order[] };
        if (parsed && Array.isArray(parsed.orders) && parsed.orders.length > 0) {
          sourceOrders = parsed.orders;
        }
      }
    } catch {
      // Fallback to in-memory orders
    }
  }

  return getCompletedOrders(sourceOrders, studentName);
}

export function getCompletedOrders(
  orders: Order[],
  studentName?: string
): Order[] {
  const completed = orders.filter((o) => o.status === 'Collected');
  if (!studentName) return completed;

  // Put the active student's completed orders first, followed by other completed campus orders
  const mine = completed.filter((o) => o.studentName === studentName);
  const others = completed.filter((o) => o.studentName !== studentName);
  return [...mine, ...others];
}

export function extractFavoriteItems(
  completedOrders: Order[],
  menuItems: MenuItem[]
): FavoriteOrderItemSummary[] {
  const counts = new Map<string, FavoriteOrderItemSummary>();

  for (const order of completedOrders) {
    for (const item of order.items) {
      const currentMenu = menuItems.find((m) => m.id === item.menuItemId);
      const existing = counts.get(item.menuItemId);
      const isAvail = Boolean(
        currentMenu && currentMenu.available && currentMenu.estimatedStock > 0
      );

      if (existing) {
        existing.orderCount += 1;
        existing.totalQuantity += item.quantity;
        existing.lastPriceInr = currentMenu?.priceInr ?? item.priceInr;
        existing.currentlyAvailable = isAvail;
      } else {
        counts.set(item.menuItemId, {
          menuItemId: item.menuItemId,
          name: currentMenu?.name ?? item.name,
          outletId: order.outletId,
          outletName: order.outletName,
          orderCount: 1,
          totalQuantity: item.quantity,
          lastPriceInr: currentMenu?.priceInr ?? item.priceInr,
          currentlyAvailable: isAvail,
        });
      }
    }
  }

  return Array.from(counts.values()).sort(
    (a, b) =>
      b.totalQuantity - a.totalQuantity ||
      b.orderCount - a.orderCount ||
      a.name.localeCompare(b.name)
  );
}

export function buildReorderCart(
  order: Order,
  outlets: Outlet[],
  menuItems: MenuItem[],
  allOrders: Order[]
): ReorderBuildResult {
  const outlet = outlets.find((o) => o.id === order.outletId);
  if (!outlet) {
    return {
      ok: false,
      outletId: order.outletId,
      outletName: order.outletName,
      cartItems: [],
      skippedItems: order.items.map((i) => i.name),
      message: `${order.outletName} is no longer active on campus.`,
    };
  }

  const activeOnline = countActiveOnlineOrders(allOrders, outlet.id);
  const capacity = computeCapacitySummary(outlet, activeOnline);

  if (!capacity.acceptingOrders) {
    return {
      ok: false,
      outletId: outlet.id,
      outletName: outlet.name,
      cartItems: [],
      skippedItems: order.items.map((i) => i.name),
      message: outlet.pausedNewOrders
        ? `${outlet.name} has temporarily paused online pre-orders.`
        : `${outlet.name} is currently at shared walk-in & online capacity.`,
    };
  }

  const cartItems: CartItem[] = [];
  const skippedItems: string[] = [];

  for (const line of order.items) {
    const liveItem = menuItems.find((m) => m.id === line.menuItemId);
    if (!liveItem || !liveItem.available || liveItem.estimatedStock <= 0) {
      skippedItems.push(line.name);
      continue;
    }

    const qty = Math.min(line.quantity, liveItem.estimatedStock);
    cartItems.push({
      menuItemId: liveItem.id,
      name: liveItem.name,
      priceInr: liveItem.priceInr,
      prepMinutes: liveItem.prepMinutes,
      quantity: qty,
      image: liveItem.image,
    });
  }

  if (cartItems.length === 0) {
    return {
      ok: false,
      outletId: outlet.id,
      outletName: outlet.name,
      cartItems: [],
      skippedItems,
      message: `Items from #${order.orderNumber} are currently sold out at ${outlet.name}.`,
    };
  }

  const skippedNote =
    skippedItems.length > 0
      ? ` Skipped unavailable: ${skippedItems.join(', ')}.`
      : '';

  return {
    ok: true,
    outletId: outlet.id,
    outletName: outlet.name,
    cartItems,
    skippedItems,
    message: `Loaded ${cartItems.reduce((s, c) => s + c.quantity, 0)} item(s) from #${order.orderNumber} into your ${outlet.name} cart.${skippedNote}`,
  };
}
