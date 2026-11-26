import { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  Clock,
  Flame,
  PackageCheck,
  Phone,
  X,
} from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import { canAccessVendorWorkspace, formatTelHref } from '../../utils/authz';
import {
  computeCapacitySummary,
  countActiveOnlineOrders,
} from '../../utils/capacityEngine';
import {
  OrderStatusText,
  VendorAccountStatusIndicator,
} from '../common/StatusIndicators';
import { VendorStatusGate } from './VendorStatusGate';

type OrderFilterTab = 'all' | 'pending' | 'active' | 'completed';

export function VendorOrdersView() {
  const {
    session,
    actor,
    outlets,
    orders,
    updateOrderStatus,
    updateOrderDelay,
  } = useCampusBite();

  const [filterTab, setFilterTab] = useState<OrderFilterTab>('all');
  const [capacityError, setCapacityError] = useState<{
    orderId: string;
    reason: string;
    suggestedSlot?: string;
  } | null>(null);
  const [delayModalOrderId, setDelayModalOrderId] = useState<string | null>(
    null
  );
  const [delayMinutes, setDelayMinutes] = useState(5);
  const [delayReason, setDelayReason] = useState(
    'Unexpected walk-in crowd at counter'
  );

  const outlet = outlets.find((o) => o.id === session.vendorOutletId);
  if (!canAccessVendorWorkspace(actor) || !outlet) {
    return <VendorStatusGate />;
  }

  const outletOrders = orders.filter((o) => o.outletId === outlet.id);
  const activeCount = countActiveOnlineOrders(orders, outlet.id);
  const capacity = computeCapacitySummary(outlet, activeCount);

  const filteredOrders = outletOrders.filter((order) => {
    if (filterTab === 'pending')
      return order.status === 'Pending Vendor Confirmation';
    if (filterTab === 'active')
      return (
        order.status === 'Vendor Confirmed' ||
        order.status === 'Preparing' ||
        order.status === 'Ready for Pickup'
      );
    if (filterTab === 'completed')
      return order.status === 'Collected' || order.status === 'Rejected';
    return true;
  });

  const handleAccept = (orderId: string) => {
    const result = updateOrderStatus(orderId, 'Vendor Confirmed');
    if (!result.ok) {
      setCapacityError({
        orderId,
        reason: result.reason || 'Shared capacity exhausted.',
        suggestedSlot: result.suggestedSlot,
      });
    } else {
      setCapacityError(null);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <VendorAccountStatusIndicator status={session.vendorStatus} compact />
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 rounded border border-slate-200">
              <Building2 className="w-3 h-3 text-slate-500" aria-hidden="true" />
              <span>Assigned Outlet ID: {outlet.id}</span>
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 tracking-tight">
            Incoming &amp; Active Orders — {outlet.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            Safe online capacity remaining:{' '}
            <strong>
              {capacity.safeOnlineOrdersRemaining} / {capacity.maxCapacityPerHour}
            </strong>{' '}
            ({capacity.offlineWalkInWorkload} walk-ins + {capacity.onlineWorkload}{' '}
            active online).
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
        {(
          [
            { id: 'all', label: `All (${outletOrders.length})` },
            {
              id: 'pending',
              label: `Pending (${outletOrders.filter((o) => o.status === 'Pending Vendor Confirmation').length})`,
            },
            {
              id: 'active',
              label: `In Kitchen (${outletOrders.filter((o) => o.status === 'Vendor Confirmed' || o.status === 'Preparing' || o.status === 'Ready for Pickup').length})`,
            },
            {
              id: 'completed',
              label: `Closed (${outletOrders.filter((o) => o.status === 'Collected' || o.status === 'Rejected').length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            aria-pressed={filterTab === tab.id}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              filterTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {capacityError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Insufficient Shared Capacity to Accept</p>
              <p className="mt-0.5">{capacityError.reason}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                updateOrderStatus(
                  capacityError.orderId,
                  'Rejected',
                  capacityError.reason,
                  capacityError.suggestedSlot
                );
                setCapacityError(null);
              }}
              className="px-3 py-1.5 font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
            >
              Reject &amp; Suggest {capacityError.suggestedSlot || 'In 25 min'}
            </button>
            <button
              type="button"
              onClick={() => setCapacityError(null)}
              className="px-3 py-1.5 font-semibold text-red-800 hover:underline cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Delay Modal / Inline Drawer */}
      {delayModalOrderId && (
        <div
          role="dialog"
          aria-label="Update pickup estimate"
          className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-amber-950">
              Send Pickup Delay Notification to Student
            </p>
            <button
              type="button"
              onClick={() => setDelayModalOrderId(null)}
              className="text-xs font-semibold text-amber-800 hover:underline cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3">
              <label
                htmlFor="delay-mins"
                className="block text-xs font-semibold text-amber-900 mb-1"
              >
                Add Delay (minutes)
              </label>
              <input
                id="delay-mins"
                type="number"
                min={2}
                max={30}
                value={delayMinutes}
                onChange={(e) =>
                  setDelayMinutes(parseInt(e.target.value, 10) || 5)
                }
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-amber-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-6">
              <label
                htmlFor="delay-reason"
                className="block text-xs font-semibold text-amber-900 mb-1"
              >
                Reason shown to student
              </label>
              <input
                id="delay-reason"
                type="text"
                value={delayReason}
                onChange={(e) => setDelayReason(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="button"
                onClick={() => {
                  updateOrderDelay(delayModalOrderId, delayMinutes, delayReason);
                  setDelayModalOrderId(null);
                }}
                className="w-full px-4 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 cursor-pointer"
              >
                Notify Student
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
          No orders in this filter view.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const telHref = formatTelHref(order.studentPhone);
            return (
              <article
                key={order.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-bold font-mono text-slate-900">
                      #{order.orderNumber}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {order.studentName}
                    </span>
                    {telHref && (
                      <a
                        href={telHref}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                      >
                        <Phone className="w-3 h-3" aria-hidden="true" />
                        <span>Call {order.studentPhone}</span>
                      </a>
                    )}
                    {order.studentRegNo && (
                      <span className="text-xs text-slate-500">
                        {order.studentRegNo}
                      </span>
                    )}
                    <span className="text-xs text-slate-400">·</span>
                    <OrderStatusText status={order.status} />
                  </div>

                  <p className="text-sm text-slate-700">
                    {order.items
                      .map((i) => `${i.quantity}× ${i.name}`)
                      .join(', ')}
                  </p>

                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    Requested: {order.requestedPickupSlot} · Est.:{' '}
                    {order.estimatedPickupLabel} · Total: ₹{order.totalAmountInr}
                    {order.delayedByMinutes
                      ? ` · Delayed +${order.delayedByMinutes}m`
                      : ''}
                  </p>
                </div>

                {/* Status Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {order.status === 'Pending Vendor Confirmation' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAccept(order.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateOrderStatus(
                            order.id,
                            'Rejected',
                            'Counter busy during requested break slot',
                            'In 25 min'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}

                  {order.status === 'Vendor Confirmed' && (
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(order.id, 'Preparing')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
                    >
                      <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Start Preparing</span>
                    </button>
                  )}

                  {order.status === 'Preparing' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateOrderStatus(
                          order.id,
                          'Ready for Pickup',
                          'Ready at pickup shelf'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mark Ready</span>
                    </button>
                  )}

                  {order.status === 'Ready for Pickup' && (
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(order.id, 'Collected')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                      <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mark Collected</span>
                    </button>
                  )}

                  {(order.status === 'Vendor Confirmed' ||
                    order.status === 'Preparing') && (
                    <button
                      type="button"
                      onClick={() => setDelayModalOrderId(order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Update ETA / Delay</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
