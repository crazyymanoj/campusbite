import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import type { PaymentMethod } from '../../types/campus';
import { isValidContactPhone } from '../../utils/authz';
import { getEvaluatedPickupSlots } from '../../utils/capacityEngine';
import { evaluateOutletForBreak } from '../../utils/matchingEngine';
import { ImageWithFallback } from '../common/ImageWithFallback';
import {
  BreakFitIndicator,
  QueueConditionIndicator,
} from '../common/StatusIndicators';

export function OutletMenuView() {
  const {
    selectedOutletId,
    outlets,
    menuItems,
    orders,
    session,
    cart,
    cartOutletId,
    reorderBanner,
    clearReorderBanner,
    closeOutletMenu,
    addToCart,
    updateCartQuantity,
    clearCart,
    submitOrder,
  } = useCampusBite();

  const outlet = outlets.find((o) => o.id === selectedOutletId);

  const evaluation = useMemo(() => {
    if (!outlet) return null;
    return evaluateOutletForBreak(
      outlet,
      menuItems,
      orders,
      session.locationId,
      session.breakMinutes
    );
  }, [outlet, menuItems, orders, session.locationId, session.breakMinutes]);

  const evaluatedSlots = useMemo(() => {
    if (!outlet || !evaluation) return [];
    return getEvaluatedPickupSlots(outlet, evaluation.capacity);
  }, [outlet, evaluation]);

  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('pay_at_pickup');
  const [checkoutPhone, setCheckoutPhone] = useState(session.phone || '');
  const [checkoutRegNo, setCheckoutRegNo] = useState(session.studentRegNo || '');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setCheckoutPhone(session.phone || '');
    setCheckoutRegNo(session.studentRegNo || '');
  }, [session.phone, session.studentRegNo]);

  useEffect(() => {
    const firstAvailable = evaluatedSlots.find((s) => s.available);
    if (firstAvailable) {
      if (!evaluatedSlots.some((s) => s.id === selectedSlotId && s.available)) {
        setSelectedSlotId(firstAvailable.id);
      }
    } else {
      setSelectedSlotId('');
    }
  }, [evaluatedSlots, selectedSlotId]);

  if (!outlet || !evaluation) return null;

  const outletItems = menuItems.filter((m) => m.outletId === outlet.id);
  const activeCart = cartOutletId === outlet.id ? cart : [];
  const subtotal = activeCart.reduce(
    (sum, item) => sum + item.priceInr * item.quantity,
    0
  );

  const handleCheckout = () => {
    if (activeCart.length === 0) {
      setFormError('Add at least one item to your cart before ordering.');
      return;
    }
    const chosenSlot = evaluatedSlots.find(
      (s) => s.id === selectedSlotId && s.available
    );
    if (!chosenSlot) {
      setFormError('No pickup slot is currently available at this outlet.');
      return;
    }
    if (!isValidContactPhone(checkoutPhone)) {
      setFormError(
        'Enter a valid 10-digit student contact phone number so the vendor can call if needed.'
      );
      return;
    }
    setFormError('');
    submitOrder({
      outletId: outlet.id,
      pickupSlotLabel: chosenSlot.label,
      estimatedPickupMinutes: Math.max(
        evaluation.capacity.estimatedWaitMinutes,
        chosenSlot.offsetMinutes
      ),
      paymentMethod,
      studentPhone: checkoutPhone,
      studentRegNo: checkoutRegNo,
    });
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        type="button"
        onClick={closeOutletMenu}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to outlets</span>
      </button>

      {/* Outlet Header Summary */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-4 aspect-[4/3] lg:aspect-auto bg-slate-100">
          <ImageWithFallback
            src={outlet.image}
            alt={outlet.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">
                {outlet.zoneLabel} · {outlet.operatingHours}
              </p>
              <BreakFitIndicator
                status={evaluation.fitStatus}
                label={evaluation.fitLabel}
              />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {outlet.name}
            </h1>
            <p className="text-sm text-slate-600">{outlet.cuisineSummary}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Walk Time</p>
              <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                {evaluation.walkingMinutes} min ({evaluation.distanceMeters}m)
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Est. Prep &amp; Wait</p>
              <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                ~{evaluation.prepWaitMinutes} min
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Queue Condition</p>
              <div className="mt-0.5">
                <QueueConditionIndicator
                  condition={evaluation.capacity.queueCondition}
                  label={evaluation.capacity.queueLabel}
                />
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-500">Shared Capacity Left</p>
              <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                {evaluation.capacity.safeOnlineOrdersRemaining} /{' '}
                {evaluation.capacity.maxCapacityPerHour}
              </p>
            </div>
          </div>

          {!evaluation.capacity.acceptingOrders && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {outlet.pausedNewOrders
                  ? 'This vendor temporarily paused online pre-orders to clear the counter queue.'
                  : 'Shared walk-in and online capacity is currently full. Check back shortly or pick a faster outlet.'}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Two-Column Menu + Contiguous Checkout Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Menu List */}
        <section
          aria-labelledby="menu-items-heading"
          className="lg:col-span-7 space-y-4"
        >
          <h2
            id="menu-items-heading"
            className="text-lg font-bold text-slate-900"
          >
            Menu Items ({outletItems.length})
          </h2>

          <div className="space-y-3">
            {outletItems.map((item) => {
              const inCart = activeCart.find((c) => c.menuItemId === item.id);
              const isItemAvailable =
                item.available &&
                item.estimatedStock > 0 &&
                evaluation.capacity.acceptingOrders;

              return (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-4"
                >
                  <div className="w-24 h-20 rounded-lg overflow-hidden shrink-0 bg-slate-100">
                    <ImageWithFallback
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                        {item.name}
                      </h3>
                      <span className="text-sm sm:text-base font-bold text-slate-900 font-mono tabular-nums shrink-0">
                        ₹{item.priceInr}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                      {item.description}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums">
                        {item.prepMinutes}m prep
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          item.available && item.estimatedStock > 0
                            ? 'text-emerald-700 font-medium'
                            : 'text-red-700 font-medium'
                        }
                      >
                        {item.available && item.estimatedStock > 0
                          ? `${item.estimatedStock} est. left`
                          : 'Unavailable'}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {inCart ? (
                      <div className="inline-flex items-center border border-slate-300 rounded-lg bg-slate-50">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, -1)}
                          aria-label={`Decrease quantity of ${item.name}`}
                          className="p-2 text-slate-700 hover:bg-slate-200 rounded-l-lg cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="px-2.5 text-xs font-bold font-mono tabular-nums text-slate-900">
                          {inCart.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={inCart.quantity >= item.estimatedStock}
                          onClick={() => updateCartQuantity(item.id, 1)}
                          aria-label={`Increase quantity of ${item.name}`}
                          className="p-2 text-slate-700 hover:bg-slate-200 rounded-r-lg disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!isItemAvailable}
                        onClick={() => addToCart(item)}
                        aria-label={`Add ${item.name} to cart`}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          isItemAvailable
                            ? 'bg-slate-900 text-white hover:bg-slate-800 cursor-pointer'
                            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Contiguous Cart & Checkout Drawer Panel */}
        <aside
          aria-labelledby="checkout-heading"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 lg:sticky lg:top-24"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-slate-700" aria-hidden="true" />
              <h2 id="checkout-heading" className="text-base font-bold text-slate-900">
                Your Order Request
              </h2>
            </div>
            {activeCart.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {reorderBanner && (
            <div
              role="status"
              className={`flex items-start justify-between gap-2 p-3 rounded-lg border text-xs ${
                reorderBanner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <span>{reorderBanner.text}</span>
              <button
                type="button"
                onClick={clearReorderBanner}
                className="font-semibold hover:underline shrink-0 cursor-pointer"
              >
                OK
              </button>
            </div>
          )}

          {cartOutletId && cartOutletId !== outlet.id && cart.length > 0 && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
              You have items from another counter in your cart. Adding an item here
              switches your active order to {outlet.name}.
            </p>
          )}

          {activeCart.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-600">
                Your cart for {outlet.name} is empty.
              </p>
              <p className="text-xs text-slate-500">
                Add items from the menu to pick a slot and request vendor
                confirmation.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Itemized Review */}
              <ul className="divide-y divide-slate-100">
                {activeCart.map((c) => (
                  <li
                    key={c.menuItemId}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {c.quantity} × {c.name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        ₹{c.priceInr} each
                      </p>
                    </div>
                    <span className="font-semibold text-slate-900 font-mono tabular-nums shrink-0">
                      ₹{c.priceInr * c.quantity}
                    </span>
                  </li>
                ))}
              </ul>

              {/* Pickup Slot Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Select Pickup Time Slot
                </label>
                <div className="space-y-1.5">
                  {evaluatedSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setSelectedSlotId(slot.id)}
                      aria-pressed={selectedSlotId === slot.id}
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                        !slot.available
                          ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                          : selectedSlotId === slot.id
                            ? 'bg-emerald-50 border-emerald-600 text-slate-900 font-semibold cursor-pointer'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 cursor-pointer'
                      }`}
                    >
                      <span>{slot.label}</span>
                      <span
                        className={
                          slot.available ? 'text-emerald-700' : 'text-red-600'
                        }
                      >
                        {slot.statusNote}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment Mode */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  Payment Method
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('pay_at_pickup')}
                    aria-pressed={paymentMethod === 'pay_at_pickup'}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                      paymentMethod === 'pay_at_pickup'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Pay at Pickup
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('demo_upi')}
                    aria-pressed={paymentMethod === 'demo_upi'}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                      paymentMethod === 'demo_upi'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Demo UPI
                  </button>
                </div>
              </div>

              {/* Student Contact Details for Vendor Calls */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="checkout-student-phone"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Student Contact Number
                  </label>
                  <span className="text-[11px] text-slate-500">
                    For vendor pickup calls
                  </span>
                </div>
                <div className="relative">
                  <Phone
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="checkout-student-phone"
                    type="tel"
                    inputMode="tel"
                    value={checkoutPhone}
                    onChange={(e) => {
                      setCheckoutPhone(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="+91 98765 43210"
                    className="w-full pl-8 pr-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <input
                  id="checkout-student-reg"
                  type="text"
                  value={checkoutRegNo}
                  onChange={(e) => setCheckoutRegNo(e.target.value)}
                  placeholder="Optional: Reg. No. or Hostel/Block"
                  aria-label="Registration number or Hostel/Block"
                  className="w-full px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {/* Total & Notice */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-base font-bold text-slate-900">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">₹{subtotal}</span>
                </div>

                <p className="text-xs text-slate-500 flex items-start gap-1.5">
                  <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Orders start as <strong>Pending Vendor Confirmation</strong> so
                    the counter can verify walk-in workload before accepting.
                  </span>
                </p>

                {formError && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {formError}
                  </p>
                )}

                <button
                  type="button"
                  disabled={!evaluation.capacity.acceptingOrders || !selectedSlotId}
                  onClick={handleCheckout}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  Submit Order Request
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
