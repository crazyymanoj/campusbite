import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_MENU_ITEMS, INITIAL_ORDERS, INITIAL_OUTLETS } from '../data/seedData';
import {
  canAcceptOrder,
  computeCapacitySummary,
  getEvaluatedPickupSlots,
} from './capacityEngine';
import { evaluateOutletForBreak, rankEvaluations } from './matchingEngine';
import {
  buildReorderCart,
  extractFavoriteItems,
  getCompletedOrders,
} from './orderHistory';
import { detectStatusChangeToasts } from './orderNotifications';

test('shared capacity engine reflects walk-in demand surges immediately', () => {
  const snacks = INITIAL_OUTLETS[0];
  const lowLoad = computeCapacitySummary(snacks, 1);
  assert.equal(lowLoad.queueCondition, 'low');
  assert.equal(lowLoad.acceptingOrders, true);

  const highWalkInOutlet = { ...snacks, offlineWalkInWorkload: 20 };
  const highLoad = computeCapacitySummary(highWalkInOutlet, 2);
  assert.equal(highLoad.queueCondition, 'high');
  assert.ok(highLoad.estimatedWaitMinutes > lowLoad.estimatedWaitMinutes);
  assert.equal(highLoad.remainingCapacity, 2);

  const fullOutlet = { ...snacks, offlineWalkInWorkload: 23 };
  const blocked = canAcceptOrder(fullOutlet, 1, 1);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reason?.includes('Shared capacity reached'));
});

test('pickup slots lock immediate pickup when capacity is critical', () => {
  const snacks = INITIAL_OUTLETS[0];
  const criticalOutlet = { ...snacks, offlineWalkInWorkload: 23 };
  const summary = computeCapacitySummary(criticalOutlet, 1);
  const slots = getEvaluatedPickupSlots(criticalOutlet, summary);
  const immediateSlot = slots.find((s) => s.id === 'slot-now');
  assert.equal(immediateSlot?.available, false);
});

test('smart food matching recommends fast outlet for 15-minute break at UniMall', () => {
  const evaluations = INITIAL_OUTLETS.map((outlet) =>
    evaluateOutletForBreak(
      outlet,
      INITIAL_MENU_ITEMS,
      INITIAL_ORDERS,
      'loc-unimall',
      15
    )
  );

  const ranked = rankEvaluations(evaluations, 'best_match');
  assert.equal(ranked[0].outlet.id, 'outlet-snacks');
  assert.equal(ranked[0].fitStatus, 'fits');
  assert.ok(ranked[0].totalEstimatedMinutes <= 15);

  const southPoint = evaluations.find((e) => e.outlet.id === 'outlet-south');
  assert.equal(southPoint?.fitStatus, 'not_recommended');
});

test('filters sort properly by lowest price and nearest outlet at Block 32', () => {
  const evaluations = INITIAL_OUTLETS.map((outlet) =>
    evaluateOutletForBreak(
      outlet,
      INITIAL_MENU_ITEMS,
      INITIAL_ORDERS,
      'loc-block32',
      20
    )
  );

  const byPrice = rankEvaluations(evaluations, 'lowest_price');
  assert.equal(byPrice[0].minAvailablePrice, 15);

  const byNearest = rankEvaluations(evaluations, 'nearest');
  assert.equal(byNearest[0].outlet.id, 'outlet-cafe');
  assert.equal(byNearest[0].walkingMinutes, 2);
});

test('order history extracts completed orders, favorites, and builds 1-click reorder cart respecting capacity', () => {
  const completed = getCompletedOrders(INITIAL_ORDERS, 'Aarav Sharma');
  assert.ok(completed.length >= 2);
  assert.ok(completed.every((o) => o.status === 'Collected'));
  assert.equal(completed[0].studentName, 'Aarav Sharma');

  const favorites = extractFavoriteItems(completed, INITIAL_MENU_ITEMS);
  assert.ok(favorites.length >= 1);
  assert.equal(favorites[0].menuItemId, 'item-chai');

  const firstCompleted = completed[0];
  const successReorder = buildReorderCart(
    firstCompleted,
    INITIAL_OUTLETS,
    INITIAL_MENU_ITEMS,
    INITIAL_ORDERS
  );
  assert.equal(successReorder.ok, true);
  assert.equal(successReorder.outletId, firstCompleted.outletId);
  assert.equal(successReorder.cartItems.length, firstCompleted.items.length);

  const pausedOutlets = INITIAL_OUTLETS.map((o) =>
    o.id === firstCompleted.outletId ? { ...o, pausedNewOrders: true } : o
  );
  const pausedReorder = buildReorderCart(
    firstCompleted,
    pausedOutlets,
    INITIAL_MENU_ITEMS,
    INITIAL_ORDERS
  );
  assert.equal(pausedReorder.ok, false);
  assert.ok(pausedReorder.message.includes('paused'));
});

test('order status toast detector alerts on Pending -> Confirmed and Preparing/Confirmed -> Ready transitions', () => {
  const prevMap = new Map(INITIAL_ORDERS.map((o) => [o.id, o.status]));

  // Confirmed transition for Aarav Sharma's pending order ord-1000
  const confirmedOrders = INITIAL_ORDERS.map((o) =>
    o.id === 'ord-1000'
      ? { ...o, status: 'Vendor Confirmed' as const, estimatedPickupLabel: 'Est. ~6 min' }
      : o
  );
  const confirmedToasts = detectStatusChangeToasts(
    prevMap,
    confirmedOrders,
    'Aarav Sharma',
    1000
  );
  assert.equal(confirmedToasts.length, 1);
  assert.equal(confirmedToasts[0].orderNumber, 'CB-412');
  assert.equal(confirmedToasts[0].newStatus, 'Vendor Confirmed');
  assert.ok(confirmedToasts[0].title.includes('Confirmed'));

  // Ready for Pickup transition from Vendor Confirmed
  const confirmedMap = new Map(confirmedOrders.map((o) => [o.id, o.status]));
  const readyOrders = confirmedOrders.map((o) =>
    o.id === 'ord-1000'
      ? { ...o, status: 'Ready for Pickup' as const, estimatedPickupLabel: 'Ready at counter now' }
      : o
  );
  const readyToasts = detectStatusChangeToasts(
    confirmedMap,
    readyOrders,
    'Aarav Sharma',
    2000
  );
  assert.equal(readyToasts.length, 1);
  assert.equal(readyToasts[0].newStatus, 'Ready for Pickup');
  assert.ok(readyToasts[0].title.includes('Ready for Pickup'));

  // Another student's order transition should not toast for Aarav Sharma
  const otherStudentConfirmed = INITIAL_ORDERS.map((o) =>
    o.id === 'ord-1003' ? { ...o, status: 'Vendor Confirmed' as const } : o
  );
  const suppressed = detectStatusChangeToasts(
    prevMap,
    otherStudentConfirmed,
    'Aarav Sharma',
    3000
  );
  assert.equal(suppressed.length, 0);
});
