import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  Clock,
  PauseCircle,
  Phone,
  PlayCircle,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useCampusBite } from '../../context/CampusBiteContext';
import {
  canAccessVendorWorkspace,
  formatTelHref,
} from '../../utils/authz';
import {
  computeCapacitySummary,
  countActiveOnlineOrders,
} from '../../utils/capacityEngine';
import {
  OrderStatusText,
  QueueConditionIndicator,
  VendorAccountStatusIndicator,
} from '../common/StatusIndicators';
import { VendorStatusGate } from './VendorStatusGate';

export function VendorDashboard() {
  const {
    session,
    actor,
    outlets,
    orders,
    setVendorTab,
    updateOrderStatus,
    updateOutletCapacity,
  } = useCampusBite();

  const [capacityWarning, setCapacityWarning] = useState<{
    orderId: string;
    reason: string;
    suggestedSlot?: string;
  } | null>(null);

  const outlet = outlets.find((o) => o.id === session.vendorOutletId);
  if (!canAccessVendorWorkspace(actor) || !outlet) {
    return <VendorStatusGate />;
  }

  const outletOrders = orders.filter((o) => o.outletId === outlet.id);

  const pendingOrders = outletOrders.filter(
    (o) => o.status === 'Pending Vendor Confirmation'
  );
  const acceptedActiveOrders = outletOrders.filter(
    (o) =>
      o.status === 'Vendor Confirmed' ||
      o.status === 'Preparing' ||
      o.status === 'Ready for Pickup'
  );
  const completedOrders = outletOrders.filter((o) => o.status === 'Collected');
  const estimatedSales = outletOrders
    .filter((o) => o.status !== 'Rejected')
    .reduce((sum, o) => sum + o.totalAmountInr, 0);

  const activeKitchenOnlineCount = countActiveOnlineOrders(orders, outlet.id);
  const capacity = computeCapacitySummary(outlet, activeKitchenOnlineCount);

  const handleAccept = (orderId: string) => {
    const res = updateOrderStatus(orderId, 'Vendor Confirmed');
    if (!res.ok) {
      setCapacityWarning({
        orderId,
        reason: res.reason || 'Shared capacity reached.',
        suggestedSlot: res.suggestedSlot,
      });
    } else {
      setCapacityWarning(null);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Verified Workspace Header (Strictly Locked to Assigned Outlet ID) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <VendorAccountStatusIndicator status={session.vendorStatus} compact />
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 rounded border border-slate-200">
              <Building2 className="w-3 h-3 text-slate-500" aria-hidden="true" />
              <span>Outlet ID: {outlet.id}</span>
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 tracking-tight">
            {outlet.name}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Vendor: {session.name} · {outlet.zoneLabel} · Scoped exclusively to your
            verified outlet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() =>
              updateOutletCapacity(outlet.id, {
                pausedNewOrders: !outlet.pausedNewOrders,
              })
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              outlet.pausedNewOrders
                ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {outlet.pausedNewOrders ? (
              <>
                <PlayCircle className="w-4 h-4" aria-hidden="true" />
                <span>Resume Online Orders</span>
              </>
            ) : (
              <>
                <PauseCircle className="w-4 h-4" aria-hidden="true" />
                <span>Pause Online Orders</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setVendorTab('rush')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <span>Open Rush Manager</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Key Operational KPI Strip */}
      <section aria-label="Counter statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">
            Today&apos;s Orders / Sales
          </p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {outletOrders.length}{' '}
            <span className="text-base font-semibold text-slate-500">
              (₹{estimatedSales})
            </span>
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {acceptedActiveOrders.length} active · {completedOrders.length}{' '}
            completed
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">
            Pending Requests
          </p>
          <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums">
            {pendingOrders.length}
          </p>
          <p className="text-xs text-slate-500">
            Require manual confirmation
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">
            Shared Workload (Online + Walk-in)
          </p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {capacity.totalWorkload}{' '}
            <span className="text-base font-normal text-slate-500">
              / {capacity.maxCapacityPerHour} hr
            </span>
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {capacity.onlineWorkload} online + {capacity.offlineWalkInWorkload}{' '}
            est. walk-ins
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            Available Prep Capacity &amp; Queue
          </p>
          <div className="flex items-center justify-between gap-2">
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {capacity.safeOnlineOrdersRemaining} left
            </p>
            <QueueConditionIndicator
              condition={capacity.queueCondition}
              label={capacity.queueLabel}
            />
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Student est. wait: ~{capacity.estimatedWaitMinutes} min
          </p>
        </div>
      </section>

      {/* Capacity Warning Alert if triggered */}
      {capacityWarning && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Cannot Accept Order — Capacity Guard</p>
              <p className="mt-0.5">{capacityWarning.reason}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                updateOrderStatus(
                  capacityWarning.orderId,
                  'Rejected',
                  capacityWarning.reason,
                  capacityWarning.suggestedSlot
                );
                setCapacityWarning(null);
              }}
              className="px-3 py-1.5 font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
            >
              Reject &amp; Suggest {capacityWarning.suggestedSlot || 'Later Slot'}
            </button>
            <button
              type="button"
              onClick={() => setCapacityWarning(null)}
              className="px-3 py-1.5 font-semibold text-red-800 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Two-column Pending Queue + Recent Orders Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-labelledby="pending-requests-heading"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2
              id="pending-requests-heading"
              className="text-base font-bold text-slate-900"
            >
              Incoming Order Requests ({pendingOrders.length})
            </h2>
            <button
              type="button"
              onClick={() => setVendorTab('orders')}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Manage all
            </button>
          </div>

          {pendingOrders.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              No pending requests right now. New student pre-orders will appear
              here for confirmation.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingOrders.map((order) => {
                const telHref = formatTelHref(order.studentPhone);
                return (
                  <article
                    key={order.id}
                    className="py-4 first:pt-1 last:pb-0 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono text-slate-500">
                          #{order.orderNumber} · {order.createdAt}
                        </p>
                        <p className="text-sm font-bold text-slate-900">
                          {order.studentName}
                        </p>
                        {(order.studentPhone || order.studentRegNo) && (
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                            {telHref ? (
                              <a
                                href={telHref}
                                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                              >
                                <Phone className="w-3 h-3" aria-hidden="true" />
                                <span>Call {order.studentPhone}</span>
                              </a>
                            ) : order.studentPhone ? (
                              <span>{order.studentPhone}</span>
                            ) : null}
                            {order.studentRegNo && (
                              <span className="text-slate-500">
                                · {order.studentRegNo}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <span className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                        ₹{order.totalAmountInr}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700">
                      {order.items
                        .map((i) => `${i.quantity}× ${i.name}`)
                        .join(', ')}
                    </p>

                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Slot: {order.requestedPickupSlot}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAccept(order.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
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
                            'Counter busy at requested slot',
                            'In 25 min'
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section
          aria-labelledby="recent-orders-table-heading"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2
              id="recent-orders-table-heading"
              className="text-base font-bold text-slate-900"
            >
              Active &amp; Recent Counter Orders
            </h2>
            <button
              type="button"
              onClick={() => setVendorTab('orders')}
              className="text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
            >
              Open order queue
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-2">Order</th>
                  <th className="py-2.5 px-2">Student &amp; Phone</th>
                  <th className="py-2.5 px-2">Items</th>
                  <th className="py-2.5 px-2 text-right">Amount</th>
                  <th className="py-2.5 pl-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {outletOrders.map((order) => {
                  const telHref = formatTelHref(order.studentPhone);
                  return (
                    <tr key={order.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-2 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        #{order.orderNumber}
                      </td>
                      <td className="py-3 px-2 text-slate-700 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">
                          {order.studentName}
                        </p>
                        {telHref && (
                          <a
                            href={telHref}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline"
                          >
                            <Phone className="w-3 h-3" aria-hidden="true" />
                            <span>{order.studentPhone}</span>
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-2 text-slate-600 max-w-[155px] truncate">
                        {order.items
                          .map((i) => `${i.quantity}× ${i.name}`)
                          .join(', ')}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        ₹{order.totalAmountInr}
                      </td>
                      <td className="py-3 pl-2 whitespace-nowrap">
                        <OrderStatusText status={order.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
