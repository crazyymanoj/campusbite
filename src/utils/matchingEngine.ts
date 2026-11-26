import type {
  BreakEvaluation,
  BreakFitStatus,
  MatchFilter,
  MenuItem,
  Order,
  Outlet,
} from '../types/campus';
import { computeCapacitySummary, countActiveOnlineOrders } from './capacityEngine';

export function getOutletDistance(outlet: Outlet, locationId: string) {
  return (
    outlet.distancesByLocation[locationId] ??
    Object.values(outlet.distancesByLocation)[0] ?? {
      distanceMeters: 250,
      walkingMinutes: 3,
    }
  );
}

export function evaluateOutletForBreak(
  outlet: Outlet,
  menuItems: MenuItem[],
  orders: Order[],
  locationId: string,
  breakMinutes: number
): BreakEvaluation {
  const activeOnlineCount = countActiveOnlineOrders(orders, outlet.id);
  const capacity = computeCapacitySummary(outlet, activeOnlineCount);
  const distance = getOutletDistance(outlet, locationId);

  const outletItems = menuItems.filter((item) => item.outletId === outlet.id && item.available);
  const minAvailablePrice =
    outletItems.length > 0
      ? Math.min(...outletItems.map((item) => item.priceInr))
      : 0;

  const walkingMinutes = distance.walkingMinutes;
  const prepWaitMinutes = capacity.estimatedWaitMinutes;
  const collectionBufferMinutes = outlet.collectionBufferMinutes;
  const totalEstimatedMinutes =
    walkingMinutes + prepWaitMinutes + collectionBufferMinutes;
  const marginMinutes = breakMinutes - totalEstimatedMinutes;

  let fitStatus: BreakFitStatus;
  let fitLabel: string;
  let reason: string;

  if (outlet.pausedNewOrders || outletItems.length === 0 || capacity.isAtCapacity) {
    fitStatus = 'not_recommended';
    fitLabel = 'Not recommended';
    reason = outlet.pausedNewOrders
      ? 'Vendor temporarily paused new online requests due to counter rush.'
      : capacity.isAtCapacity
        ? `At full capacity (${capacity.totalWorkload}/${capacity.maxCapacityPerHour} active with ${capacity.offlineWalkInWorkload} walk-ins).`
        : 'No menu items currently available.';
  } else if (marginMinutes >= 2) {
    fitStatus = 'fits';
    fitLabel = 'Fits your break';
    reason = `${walkingMinutes}m walk + ${prepWaitMinutes}m est. prep + ${collectionBufferMinutes}m pickup = ${totalEstimatedMinutes}m total (${marginMinutes}m spare before class).`;
  } else if (marginMinutes >= -1) {
    fitStatus = 'tight';
    fitLabel = 'Tight timing';
    reason = `${walkingMinutes}m walk + ${prepWaitMinutes}m est. prep + ${collectionBufferMinutes}m pickup = ${totalEstimatedMinutes}m total (leaves minimal buffer in your ${breakMinutes}m break).`;
  } else {
    fitStatus = 'not_recommended';
    fitLabel = 'Not recommended';
    reason = `Estimated ${totalEstimatedMinutes}m total (${walkingMinutes}m walk + ${prepWaitMinutes}m wait + ${collectionBufferMinutes}m pickup) exceeds your ${breakMinutes}m break by ${Math.abs(marginMinutes)}m.`;
  }

  return {
    outlet,
    capacity,
    distanceMeters: distance.distanceMeters,
    walkingMinutes,
    prepWaitMinutes,
    collectionBufferMinutes,
    totalEstimatedMinutes,
    marginMinutes,
    fitStatus,
    fitLabel,
    reason,
    minAvailablePrice,
    availableItemsCount: outletItems.length,
  };
}

const FIT_WEIGHT: Record<BreakFitStatus, number> = {
  fits: 0,
  tight: 1,
  not_recommended: 2,
};

const QUEUE_WEIGHT: Record<string, number> = {
  low: 0,
  moderate: 1,
  high: 2,
  critical: 3,
};

export function rankEvaluations(
  evaluations: BreakEvaluation[],
  filter: MatchFilter
): BreakEvaluation[] {
  const copy = [...evaluations];

  copy.sort((a, b) => {
    switch (filter) {
      case 'lowest_price': {
        const priceDiff = (a.minAvailablePrice || 999) - (b.minAvailablePrice || 999);
        if (priceDiff !== 0) return priceDiff;
        return a.totalEstimatedMinutes - b.totalEstimatedMinutes;
      }
      case 'fastest_prep': {
        const prepDiff = a.prepWaitMinutes - b.prepWaitMinutes;
        if (prepDiff !== 0) return prepDiff;
        return a.totalEstimatedMinutes - b.totalEstimatedMinutes;
      }
      case 'nearest': {
        const walkDiff = a.walkingMinutes - b.walkingMinutes;
        if (walkDiff !== 0) return walkDiff;
        return a.distanceMeters - b.distanceMeters;
      }
      case 'least_crowded': {
        const utilDiff = a.capacity.utilizationPercent - b.capacity.utilizationPercent;
        if (utilDiff !== 0) return utilDiff;
        return a.totalEstimatedMinutes - b.totalEstimatedMinutes;
      }
      case 'best_match':
      default: {
        // Availability & break suitability first, then queue condition, total time, and price
        const fitDiff = FIT_WEIGHT[a.fitStatus] - FIT_WEIGHT[b.fitStatus];
        if (fitDiff !== 0) return fitDiff;
        const queueDiff =
          QUEUE_WEIGHT[a.capacity.queueCondition] -
          QUEUE_WEIGHT[b.capacity.queueCondition];
        if (queueDiff !== 0) return queueDiff;
        const timeDiff = a.totalEstimatedMinutes - b.totalEstimatedMinutes;
        if (timeDiff !== 0) return timeDiff;
        return a.minAvailablePrice - b.minAvailablePrice;
      }
    }
  });

  return copy;
}
