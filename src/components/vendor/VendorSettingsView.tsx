import { Building2, LogOut, RotateCcw, ShieldCheck } from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import { DEMO_ACCOUNTS } from '../../data/seedData';
import { canAccessVendorWorkspace } from '../../utils/authz';
import { VendorAccountStatusIndicator } from '../common/StatusIndicators';
import { VendorStatusGate } from './VendorStatusGate';

export function VendorSettingsView() {
  const {
    session,
    actor,
    outlets,
    updateOutletCapacity,
    switchDemoAccount,
    resetDemoData,
    logout,
  } = useCampusBite();

  const outlet = outlets.find((o) => o.id === session.vendorOutletId);
  if (!canAccessVendorWorkspace(actor) || !outlet) {
    return <VendorStatusGate />;
  }

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Vendor Counter Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Verified vendor credentials, locked outlet ID assignment, and operating
          hours.
        </p>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs text-slate-500">Verified Vendor Operator</p>
            <p className="text-lg font-bold text-slate-900">
              {session.name} · {outlet.name}
            </p>
            <p className="text-xs text-slate-500">{outlet.zoneLabel}</p>
          </div>
          <VendorAccountStatusIndicator status={session.vendorStatus} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              Assigned Unique Outlet ID (Admin-Locked)
            </span>
            <div className="px-3 py-2 text-sm font-mono font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>{outlet.id}</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="settings-hours"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Operating Hours
            </label>
            <input
              id="settings-hours"
              type="text"
              value={outlet.operatingHours}
              onChange={(e) =>
                updateOutletCapacity(outlet.id, {
                  operatingHours: e.target.value,
                })
              }
              className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-slate-700" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">
            Demo Accounts &amp; Session
          </h2>
        </div>
        <p className="text-xs text-slate-600">
          Each verified vendor account can only modify its own assigned outlet ID.
          Switch to another clearly labelled demo account below to test Student or
          Admin workflows.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {DEMO_ACCOUNTS.filter((d) => d.accountId !== session.accountId).map(
            (preset) => (
              <button
                key={preset.accountId}
                type="button"
                onClick={() => switchDemoAccount(preset.accountId)}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-left rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <span className="text-xs font-semibold text-slate-900 truncate">
                  {preset.label}
                </span>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 shrink-0">
                  {preset.badgeLabel}
                </span>
              </button>
            )
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Demo Data</span>
          </button>

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </section>
    </main>
  );
}
