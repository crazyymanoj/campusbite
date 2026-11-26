import { AlertTriangle, Check, Clock, XCircle } from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import type { OrderStatus } from '../../types/campus';
import { OrderStatusText } from '../common/StatusIndicators';

const ORDER_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'Pending Vendor Confirmation', label: 'Order requested' },
  { status: 'Vendor Confirmed', label: 'Vendor confirmed' },
  { status: 'Preparing', label: 'Preparing' },
  { status: 'Ready for Pickup', label: 'Ready for pickup' },
  { status: 'Collected', label: 'Collected' },
];

function getStepIndex(status: OrderStatus): number {
  return ORDER_STEPS.findIndex((s) => s.status === status);
}

export function MyOrdersView() {
  const { session, orders, setStudentTab } = useCampusBite();

  // Show current student's orders first, plus sample orders clearly labeled
  const myOrders = orders.filter((o) => o.studentName === session.name);
  const otherSampleOrders = orders.filter((o) => o.studentName !== session.name);

  const renderOrderCard = (order: (typeof orders)[number], isMine: boolean) => {
    const currentStep = getStepIndex(order.status);
    const isRejected = order.status === 'Rejected';

    return (
      <article
        key={order.id}
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500 font-medium">
              <span className="font-mono font-semibold text-slate-700">
                #{order.orderNumber}
              </span>{' '}
              · {order.outletName} ·{' '}
              {isMine ? 'Your order' : `Sample student (${order.studentName})`}
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
            </h2>
          </div>

          <div className="sm:text-right space-y-1 shrink-0">
            <OrderStatusText status={order.status} />
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {order.estimatedPickupLabel} · ₹{order.totalAmountInr}
            </p>
          </div>
        </div>

        {/* Delay or Rejection Alert */}
        {order.delayedByMinutes && order.delayedByMinutes > 0 && !isRejected && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Pickup time updated (+{order.delayedByMinutes} min delay)
              </p>
              <p className="mt-0.5 text-amber-800">
                {order.delayReason || 'High walk-in demand at counter.'} · New
                estimated pickup: {order.estimatedPickupLabel}.
              </p>
            </div>
          </div>
        )}

        {isRejected ? (
          <div
            role="status"
            className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900"
          >
            <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">Order Request Declined by Vendor</p>
              <p className="mt-0.5 text-red-800">
                {order.vendorNote ||
                  'Counter reached shared walk-in & online capacity.'}
                {order.suggestedAlternateSlot
                  ? ` Suggested pickup slot: ${order.suggestedAlternateSlot}.`
                  : ''}
              </p>
            </div>
          </div>
        ) : (
          /* 5-Step Progress Tracker */
          <div aria-label="Order progress" className="pt-2">
            <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {ORDER_STEPS.map((step, idx) => {
                const completed = idx < currentStep || order.status === 'Collected';
                const current = idx === currentStep && order.status !== 'Collected';

                return (
                  <li
                    key={step.status}
                    className={`p-3 rounded-xl border text-xs flex items-center sm:flex-col sm:items-start gap-2.5 ${
                      completed
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        : current
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                        completed
                          ? 'bg-emerald-600 text-white'
                          : current
                            ? 'bg-white text-slate-900'
                            : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {completed ? (
                        <Check className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <span className="font-semibold leading-snug">
                      {idx + 1}. {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Requested slot: <strong className="text-slate-700">{order.requestedPickupSlot}</strong>{' '}
            · Payment:{' '}
            {order.paymentMethod === 'pay_at_pickup'
              ? 'Pay at Pickup'
              : 'Demo UPI'}
          </span>
          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Updated {order.updatedAt}</span>
          </span>
        </div>

        {order.vendorNote && !isRejected && (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            Counter note: {order.vendorNote}
          </p>
        )}
      </article>
    );
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Order Tracking
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live progress updates from vendor confirmation through counter pickup.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setStudentTab('home')}
          className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
        >
          Plan Another Order
        </button>
      </div>

      {myOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">
            No orders placed under {session.name} yet
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Select a campus outlet from Home, add items to your cart, and submit an
            order request to track it live here.
          </p>
          <button
            type="button"
            onClick={() => setStudentTab('home')}
            className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
          >
            Find Food for Your Break
          </button>
        </div>
      ) : (
        <section aria-label="Your active and past orders" className="space-y-4">
          {myOrders.map((o) => renderOrderCard(o, true))}
        </section>
      )}

      {otherSampleOrders.length > 0 && (
        <section aria-label="Illustrative campus orders" className="space-y-4 pt-4">
          <h2 className="text-base font-bold text-slate-800">
            Illustrative Campus Counter Queue ({otherSampleOrders.length})
          </h2>
          <div className="space-y-4">
            {otherSampleOrders.map((o) => renderOrderCard(o, false))}
          </div>
        </section>
      )}
    </main>
  );
}
