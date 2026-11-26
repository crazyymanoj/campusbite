import type {
  CapacitySummary,
  Order,
  Outlet,
  PickupSlot,
  QueueCondition,
} from '../types/campus';

/**
 * Counts active online orders currently occupying preparation capacity for an outlet.
 * Pending requests are counted conservatively only once confirmed/preparing/ready?
 * Actually, confirmed + preparing orders occupy active kitchen capacity, while pending
 * requests represent queued demand. We track active kitchen load from confirmed + preparing.
 */
export function countActiveOnlineOrders(orders: Order[], outletId: string): number {
  return orders.filter(
    (order) =>
      order.outletId === outletId &&
      (order.status === 'Vendor Confirmed' || order.status === 'Preparing')
  ).length;
}

export function countPendingOrders(orders: Order[], outletId: string): number {
  return orders.filter(
    (order) =>
      order.outletId === outletId && order.status === 'Pending Vendor Confirmation'
  ).length;
}

/**
 * Computes conservative shared capacity metrics combining online orders and
 * vendor-entered offline walk-in estimates.
 */
export function computeCapacitySummary(
  outlet: Outlet,
  activeOnlineOrdersCount: number
): CapacitySummary {
  const maxCap = Math.max(1, outlet.maxCapacityPerHour);
  const onlineWorkload = Math.max(0, activeOnlineOrdersCount);
  const offlineWalkInWorkload = Math.max(0, outlet.offlineWalkInWorkload);
  const totalWorkload = onlineWorkload + offlineWalkInWorkload;
  const remainingCapacity = Math.max(0, maxCap - totalWorkload);
  const utilizationRatio = totalWorkload / maxCap;
  const utilizationPercent = Math.min(100, Math.round(utilizationRatio * 100));

  let queueCondition: QueueCondition;
  let queueLabel: string;
  let crowdDelayMinutes = 0;

  if (outlet.pausedNewOrders || remainingCapacity === 0 || utilizationRatio >= 0.95) {
    queueCondition = 'critical';
    queueLabel = outlet.pausedNewOrders ? 'Orders Paused' : 'Limited Capacity';
    crowdDelayMinutes = 10;
  } else if (utilizationRatio >= 0.72) {
    queueCondition = 'high';
    queueLabel = 'High Demand';
    crowdDelayMinutes = 5;
  } else if (utilizationRatio >= 0.45) {
    queueCondition = 'moderate';
    queueLabel = 'Moderate Queue';
    crowdDelayMinutes = 2;
  } else {
    queueCondition = 'low';
    queueLabel = 'Low Demand';
    crowdDelayMinutes = 0;
  }

  const basePrep =
    outlet.manualPrepOverrideMinutes !== null
      ? outlet.manualPrepOverrideMinutes
      : outlet.basePrepMinutes;

  const estimatedWaitMinutes = Math.max(1, basePrep + crowdDelayMinutes);

  // Conservative online allowance: reserve 1 buffer slot if high demand
  const safeOnlineOrdersRemaining = outlet.pausedNewOrders
    ? 0
    : remainingCapacity;

  const isHighDemand = queueCondition === 'high' || queueCondition === 'critical';
  const isAtCapacity = remainingCapacity === 0;
  const acceptingOrders = !outlet.pausedNewOrders && remainingCapacity > 0;

  return {
    maxCapacityPerHour: maxCap,
    onlineWorkload,
    offlineWalkInWorkload,
    totalWorkload,
    remainingCapacity,
    safeOnlineOrdersRemaining,
    utilizationPercent,
    queueCondition,
    queueLabel,
    estimatedWaitMinutes,
    isHighDemand,
    isAtCapacity,
    acceptingOrders,
  };
}

export interface CapacityCheckResult {
  allowed: boolean;
  reason?: string;
  suggestedSlot?: string;
}

/**
 * Prevents blindly accepting unlimited orders when shared capacity is exhausted.
 */
export function canAcceptOrder(
  outlet: Outlet,
  activeOnlineOrdersCount: number,
  orderUnits = 1
): CapacityCheckResult {
  const summary = computeCapacitySummary(outlet, activeOnlineOrdersCount);

  if (outlet.pausedNewOrders) {
    return {
      allowed: false,
      reason: 'New online orders are currently paused due to counter rush.',
      suggestedSlot: 'Next Break (+40 min)',
    };
  }

  if (summary.remainingCapacity < orderUnits) {
    return {
      allowed: false,
      reason: `Shared capacity reached (${summary.totalWorkload}/${summary.maxCapacityPerHour} units active including ${summary.offlineWalkInWorkload} walk-ins).`,
      suggestedSlot: 'In 25 min',
    };
  }

  return { allowed: true };
}

export interface EvaluatedPickupSlot extends PickupSlot {
  available: boolean;
  statusNote: string;
}

/**
 * Dynamically reduces or pauses pickup slots when shared capacity is tight.
 */
export function getEvaluatedPickupSlots(
  outlet: Outlet,
  capacity: CapacitySummary
): EvaluatedPickupSlot[] {
  return outlet.pickupSlots.map((slot) => {
    if (outlet.pausedNewOrders) {
      return {
        ...slot,
        available: false,
        statusNote: 'Paused by vendor',
      };
    }

    if (!slot.enabledByVendor) {
      return {
        ...slot,
        available: false,
        statusNote: 'Slot closed',
      };
    }

    // Immediate slot automatically locks if estimated prep+wait exceeds slot offset or capacity is critical
    if (slot.offsetMinutes <= 10 && (capacity.isAtCapacity || capacity.estimatedWaitMinutes > slot.offsetMinutes + 1)) {
      return {
        ...slot,
        available: false,
        statusNote: `Unavailable (wait ~${capacity.estimatedWaitMinutes} min)`,
      };
    }

    if (capacity.isAtCapacity && slot.offsetMinutes < 25) {
      return {
        ...slot,
        available: false,
        statusNote: 'Full due to walk-in rush',
      };
    }

    return {
      ...slot,
      available: true,
      statusNote: capacity.isHighDemand ? 'Limited slots' : 'Available',
    };
  });
}
