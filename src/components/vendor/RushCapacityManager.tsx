import { AlertTriangle, Building2, Info, Minus, Plus, RotateCcw } from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import { canAccessVendorWorkspace } from '../../utils/authz';
import {
  computeCapacitySummary,
  countActiveOnlineOrders,
  getEvaluatedPickupSlots,
} from '../../utils/capacityEngine';
import {
  QueueConditionIndicator,
  VendorAccountStatusIndicator,
} from '../common/StatusIndicators';
import { VendorStatusGate } from './VendorStatusGate';

export function RushCapacityManager() {
  const {
    session,
    actor,
    outlets,
    orders,
    updateOutletCapacity,
    togglePickupSlot,
  } = useCampusBite();

  const outlet = outlets.find((o) => o.id === session.vendorOutletId);
  if (!canAccessVendorWorkspace(actor) || !outlet) {
    return <VendorStatusGate />;
  }

  const activeOnlineCount = countActiveOnlineOrders(orders, outlet.id);
  const capacity = computeCapacitySummary(outlet, activeOnlineCount);
  const slots = getEvaluatedPickupSlots(outlet, capacity);

  const onlinePct = Math.min(
    100,
    Math.round((capacity.onlineWorkload / capacity.maxCapacityPerHour) * 100)
  );
  const walkInPct = Math.min(
    100 - onlinePct,
    Math.round(
      (capacity.offlineWalkInWorkload / capacity.maxCapacityPerHour) * 100
    )
  );

  const adjustWalkIn = (delta: number) => {
    const next = Math.max(0, outlet.offlineWalkInWorkload + delta);
    updateOutletCapacity(outlet.id, { offlineWalkInWorkload: next });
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
            Rush &amp; Capacity Manager — {outlet.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage preparation capacity and pickup slots for your assigned campus
            outlet.
          </p>
        </div>
      </div>

      {/* Explicit Transparency Notice */}
      <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-700">
        <Info className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong>Vendor-Entered Estimate:</strong> Walk-in customer demand is
          manually entered by counter staff—not automatically detected by sensors.
          Any update here immediately recalculates student wait times, pickup slot
          availability, and order acceptance limits.
        </p>
      </div>

      {/* Shared Capacity Meter */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Combined Hourly Counter Load
            </h2>
            <p className="text-xs text-slate-500">
              Last walk-in update: {outlet.lastWalkInUpdatedAt}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <QueueConditionIndicator
              condition={capacity.queueCondition}
              label={capacity.queueLabel}
            />
            <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
              {capacity.totalWorkload} / {capacity.maxCapacityPerHour} units (
              {capacity.utilizationPercent}%)
            </span>
          </div>
        </div>

        {/* Stacked Progress Bar */}
        <div
          aria-label="Shared capacity breakdown"
          className="h-4 w-full bg-slate-100 rounded-full overflow-hidden flex border border-slate-200"
        >
          <div
            style={{ width: `${onlinePct}%` }}
            className="bg-slate-900 h-full transition-all"
            title={`Online active orders: ${capacity.onlineWorkload}`}
          />
          <div
            style={{ width: `${walkInPct}%` }}
            className={`h-full transition-all ${
              capacity.isHighDemand ? 'bg-orange-500' : 'bg-amber-400'
            }`}
            title={`Walk-in workload estimate: ${capacity.offlineWalkInWorkload}`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-5">
            <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
              <span className="w-3 h-3 rounded-xs bg-slate-900 inline-block" />
              <span>Online Active Orders: {capacity.onlineWorkload}</span>
            </span>
            <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
              <span className="w-3 h-3 rounded-xs bg-orange-500 inline-block" />
              <span>
                Est. Offline Walk-Ins: {capacity.offlineWalkInWorkload}
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-emerald-700 font-semibold">
              <span className="w-3 h-3 rounded-xs bg-slate-200 border border-slate-300 inline-block" />
              <span>
                Safe Online Capacity Remaining:{' '}
                {capacity.safeOnlineOrdersRemaining}
              </span>
            </span>
          </div>

          <span className="font-mono font-bold text-slate-900 tabular-nums">
            Student Est. Wait: ~{capacity.estimatedWaitMinutes} min
          </span>
        </div>

        {capacity.isHighDemand && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3.5 bg-orange-50 border border-orange-200 rounded-xl text-xs text-orange-900"
          >
            <AlertTriangle className="w-4 h-4 text-orange-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                High-Demand Guard Active — Student Wait Time Increased
              </p>
              <p className="mt-0.5">
                {capacity.isAtCapacity
                  ? 'Shared capacity is full. Immediate pickup slots are locked and new requests require manual rejection or later slots.'
                  : `Only ${capacity.safeOnlineOrdersRemaining} safe online order slot(s) remain before counter saturation.`}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Walk-in & Capacity Controls */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <h2 className="text-base font-bold text-slate-900">
            Adjust Walk-In Demand &amp; Hourly Capacity
          </h2>

          {/* Quick Walk-In Stepper */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="walkin-slider"
                className="text-sm font-semibold text-slate-800"
              >
                Estimated Offline Walk-In Customers (per hour)
              </label>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {outlet.offlineWalkInWorkload}
              </span>
            </div>

            <input
              id="walkin-slider"
              type="range"
              min={0}
              max={outlet.maxCapacityPerHour + 6}
              value={outlet.offlineWalkInWorkload}
              onChange={(e) =>
                updateOutletCapacity(outlet.id, {
                  offlineWalkInWorkload: parseInt(e.target.value, 10) || 0,
                })
              }
              className="w-full accent-slate-900 cursor-pointer"
            />

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => adjustWalkIn(-3)}
                className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                -3 Walk-ins
              </button>
              <button
                type="button"
                onClick={() => adjustWalkIn(-1)}
                aria-label="Decrease walk-in workload by 1"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>1</span>
              </button>
              <button
                type="button"
                onClick={() => adjustWalkIn(1)}
                aria-label="Increase walk-in workload by 1"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>1</span>
              </button>
              <button
                type="button"
                onClick={() => adjustWalkIn(3)}
                className="px-3 py-2 text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
              >
                +3 Walk-ins
              </button>
              <button
                type="button"
                onClick={() => adjustWalkIn(6)}
                className="px-3 py-2 text-xs font-semibold bg-orange-600 text-white rounded-lg hover:bg-orange-700 cursor-pointer"
              >
                Sudden Break Rush (+6)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label
                htmlFor="max-capacity-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Maximum Prep Capacity (orders/hr)
              </label>
              <input
                id="max-capacity-input"
                type="number"
                min={5}
                max={100}
                value={outlet.maxCapacityPerHour}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val) && val >= 5 && val <= 100) {
                    updateOutletCapacity(outlet.id, { maxCapacityPerHour: val });
                  }
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="prep-override-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Base Preparation Time (minutes)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="prep-override-input"
                  type="number"
                  min={1}
                  max={45}
                  value={
                    outlet.manualPrepOverrideMinutes ?? outlet.basePrepMinutes
                  }
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!Number.isNaN(val) && val >= 1 && val <= 45) {
                      updateOutletCapacity(outlet.id, {
                        manualPrepOverrideMinutes: val,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {outlet.manualPrepOverrideMinutes !== null && (
                  <button
                    type="button"
                    onClick={() =>
                      updateOutletCapacity(outlet.id, {
                        manualPrepOverrideMinutes: null,
                      })
                    }
                    title="Reset to default prep time"
                    aria-label="Reset prep time to default"
                    className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 text-slate-600" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Temporarily Pause New Online Orders
              </p>
              <p className="text-xs text-slate-500">
                Immediately prevents students from submitting new requests to this
                counter.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={outlet.pausedNewOrders}
              onClick={() =>
                updateOutletCapacity(outlet.id, {
                  pausedNewOrders: !outlet.pausedNewOrders,
                })
              }
              className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                outlet.pausedNewOrders
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {outlet.pausedNewOrders ? 'Orders Paused' : 'Accepting Requests'}
            </button>
          </div>
        </section>

        {/* Pickup Slot Availability */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Pickup Slot Availability
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Toggle slots manually or let high wait times auto-lock immediate
              slots.
            </p>
          </div>

          <div className="space-y-2.5">
            {slots.map((slot) => (
              <div
                key={slot.id}
                className="p-3.5 border border-slate-200 rounded-xl flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {slot.label}
                  </p>
                  <p
                    className={`text-xs mt-0.5 ${
                      slot.available ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    Student sees: {slot.statusNote}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => togglePickupSlot(outlet.id, slot.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer shrink-0 ${
                    slot.enabledByVendor
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {slot.enabledByVendor ? 'Enabled' : 'Closed'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
