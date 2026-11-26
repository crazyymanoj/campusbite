import { useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Building2,
  Check,
  ExternalLink,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import type { VendorApplication, VendorApplicationStatus } from '../../types/campus';
import {
  canAccessAdminFeatures,
  formatTelHref,
  generateUniqueOutletId,
  isOutletAssignedToAnotherApprovedVendor,
} from '../../utils/authz';
import {
  OrderStatusText,
  VendorAccountStatusIndicator,
} from '../common/StatusIndicators';

type AppStatusFilter = 'all' | VendorApplicationStatus;

export function AdminDashboard() {
  const {
    session,
    actor,
    adminTab,
    outlets,
    orders,
    vendorApplications,
    approveVendorApplication,
    rejectVendorApplication,
    setVendorAccountStatus,
    assignVendorOutlet,
    loginAsApplicationAccount,
  } = useCampusBite();

  const [statusFilter, setStatusFilter] = useState<AppStatusFilter>('all');
  const [outletChoices, setOutletChoices] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (!canAccessAdminFeatures(actor)) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-2xl p-6 text-sm text-red-900 space-y-2"
        >
          <p className="font-bold">Access Denied — Administrator Required</p>
          <p className="text-xs">
            Your current account ({session.role}) does not have administrator
            permissions to review vendor applications or modify outlet assignments.
          </p>
        </div>
      </main>
    );
  }

  const pendingCount = vendorApplications.filter(
    (a) => a.status === 'pending'
  ).length;
  const approvedCount = vendorApplications.filter(
    (a) => a.status === 'approved'
  ).length;
  const suspendedCount = vendorApplications.filter(
    (a) => a.status === 'suspended'
  ).length;
  const rejectedCount = vendorApplications.filter(
    (a) => a.status === 'rejected'
  ).length;

  const filteredApplications = vendorApplications.filter((app) =>
    statusFilter === 'all' ? true : app.status === statusFilter
  );

  const getProposedOutletId = (app: VendorApplication) => {
    if (outletChoices[app.id]) return outletChoices[app.id];
    if (app.assignedOutletId && app.assignedOutletId !== 'unassigned') {
      return app.assignedOutletId;
    }
    return '__new__';
  };

  const handleApprove = (app: VendorApplication) => {
    const selectedOutlet = getProposedOutletId(app);
    const res = approveVendorApplication(app.id, {
      outletId: selectedOutlet,
      reviewNote: reviewNotes[app.id],
    });
    if (!res.ok) {
      setActionBanner({
        type: 'error',
        text: res.error || 'Could not approve vendor application.',
      });
      return;
    }
    setActionBanner({
      type: 'success',
      text: `Verified ${app.applicantName} (${app.outletName}) and assigned unique outlet ID: ${res.assignedOutletId}.`,
    });
  };

  const handleReject = (app: VendorApplication) => {
    const res = rejectVendorApplication(
      app.id,
      reviewNotes[app.id] || 'Declined after campus vendor compliance review.'
    );
    if (!res.ok) {
      setActionBanner({
        type: 'error',
        text: res.error || 'Unable to reject application.',
      });
      return;
    }
    setActionBanner({
      type: 'success',
      text: `Rejected vendor application for ${app.outletName}.`,
    });
  };

  const handleSuspend = (app: VendorApplication) => {
    const res = setVendorAccountStatus(
      app.id,
      'suspended',
      reviewNotes[app.id] ||
        'Account suspended by administrator — counter edits disabled.'
    );
    if (!res.ok) {
      setActionBanner({
        type: 'error',
        text: res.error || 'Unable to suspend vendor account.',
      });
      return;
    }
    setActionBanner({
      type: 'success',
      text: `Suspended ${app.applicantName} (${app.outletName}). Vendor management access has been immediately revoked.`,
    });
  };

  const handleReassignOutlet = (app: VendorApplication, nextOutletId: string) => {
    const res = assignVendorOutlet(app.id, nextOutletId);
    if (!res.ok) {
      setActionBanner({
        type: 'error',
        text: res.error || 'Cannot assign duplicate outlet ID.',
      });
      return;
    }
    setActionBanner({
      type: 'success',
      text: `Assigned unique outlet ID ${res.assignedOutletId} to ${app.applicantName}.`,
    });
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold rounded-md bg-slate-900 text-white">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admin Console</span>
            </span>
            <span className="text-xs text-slate-500">
              Signed in as {session.name}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 tracking-tight">
            Vendor Verification &amp; Outlet Governance
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review incoming vendor onboarding requests, assign unique outlet IDs,
            and enforce verified-only counter access.
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600 max-w-md">
          <p className="font-semibold text-slate-800">
            Backend &amp; RBAC Security Boundary
          </p>
          <p className="mt-0.5">
            Permissions are enforced in Firestore Security Rules, backend checks,
            and service guards—never just UI link hiding.
          </p>
        </div>
      </section>

      {/* KPI Strip */}
      <section aria-label="Admin overview metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Pending Review</p>
          <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums">
            {pendingCount}
          </p>
          <p className="text-xs text-slate-500">Awaiting admin verification</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Verified Vendors</p>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {approvedCount}
          </p>
          <p className="text-xs text-slate-500">1:1 unique outlet ID bound</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">
            Suspended / Rejected
          </p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {suspendedCount + rejectedCount}
          </p>
          <p className="text-xs text-slate-500">
            {suspendedCount} suspended · {rejectedCount} rejected
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Active Campus Outlets</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {outlets.length}
          </p>
          <p className="text-xs text-slate-500">Unique outlet IDs registered</p>
        </div>
      </section>

      {actionBanner && (
        <div
          role={actionBanner.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-xl border flex items-start justify-between gap-3 text-xs ${
            actionBanner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {actionBanner.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
            ) : (
              <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
            )}
            <p className="font-medium">{actionBanner.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="font-semibold hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {adminTab === 'applications' && (
        <section aria-label="Vendor application queue" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">
              Vendor Onboarding Applications ({filteredApplications.length})
            </h2>

            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: `All (${vendorApplications.length})` },
                  { id: 'pending', label: `Pending (${pendingCount})` },
                  { id: 'approved', label: `Verified (${approvedCount})` },
                  { id: 'suspended', label: `Suspended (${suspendedCount})` },
                  { id: 'rejected', label: `Rejected (${rejectedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  aria-pressed={statusFilter === tab.id}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {filteredApplications.map((app) => {
              const telHref = formatTelHref(app.contactNumber);
              const suggestedNewId = generateUniqueOutletId(
                app.outletName,
                outlets.map((o) => o.id)
              );
              const selectedOutletChoice = getProposedOutletId(app);

              return (
                <article
                  key={app.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base sm:text-lg font-bold text-slate-900">
                          {app.outletName}
                        </h3>
                        <VendorAccountStatusIndicator status={app.status} compact />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">
                          Applicant: {app.applicantName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          <span>{app.outletLocation}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Submitted {app.createdAt}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {telHref && (
                        <a
                          href={telHref}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200"
                        >
                          <Phone className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                          <span>{app.contactNumber}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => loginAsApplicationAccount(app.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View as Vendor</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">
                    <strong className="text-slate-900">Business Details:</strong>{' '}
                    {app.businessDetails}
                  </p>

                  {app.reviewNote && (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <strong>Review Note:</strong> {app.reviewNote}
                      {app.reviewedBy ? ` · Reviewed by ${app.reviewedBy}` : ''}
                    </p>
                  )}

                  {/* Admin Decision & Unique Outlet Assignment Bar */}
                  <div className="pt-2 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                    <div className="lg:col-span-4">
                      <label
                        htmlFor={`outlet-assign-${app.id}`}
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Unique Outlet ID Assignment
                      </label>
                      <select
                        id={`outlet-assign-${app.id}`}
                        value={selectedOutletChoice}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOutletChoices((prev) => ({
                            ...prev,
                            [app.id]: val,
                          }));
                          if (app.status === 'approved' && val !== '__new__') {
                            handleReassignOutlet(app, val);
                          }
                        }}
                        className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="__new__">
                          + Provision New Outlet ({suggestedNewId})
                        </option>
                        {outlets.map((o) => {
                          const takenBy = isOutletAssignedToAnotherApprovedVendor(
                            o.id,
                            vendorApplications,
                            app.id
                          );
                          return (
                            <option
                              key={o.id}
                              value={o.id}
                              disabled={Boolean(takenBy)}
                            >
                              {o.id} — {o.name}
                              {takenBy
                                ? ` (Assigned to ${takenBy.applicantName})`
                                : ' (Unassigned)'}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="lg:col-span-4">
                      <label
                        htmlFor={`review-note-${app.id}`}
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Admin Review Note (optional)
                      </label>
                      <input
                        id={`review-note-${app.id}`}
                        type="text"
                        value={reviewNotes[app.id] ?? ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({
                            ...prev,
                            [app.id]: e.target.value,
                          }))
                        }
                        placeholder="Verification note or rejection reason"
                        className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div className="lg:col-span-4 flex flex-wrap items-center gap-2 lg:justify-end">
                      {(app.status === 'pending' ||
                        app.status === 'rejected' ||
                        app.status === 'suspended') && (
                        <button
                          type="button"
                          onClick={() => handleApprove(app)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {app.status === 'suspended'
                              ? 'Reactivate & Verify'
                              : 'Approve & Assign Outlet'}
                          </span>
                        </button>
                      )}

                      {app.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleReject(app)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      )}

                      {app.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleSuspend(app)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Suspend Vendor</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {adminTab === 'vendors' && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Vendor Accounts &amp; Assigned Outlet Controls
            </h2>
            <p className="text-xs text-slate-600">
              Each Verified vendor account is locked to a single unique outlet ID.
              Suspending an account immediately disables vendor management actions.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-3">Vendor</th>
                  <th className="py-3 px-3">Outlet Name</th>
                  <th className="py-3 px-3">Unique Outlet ID</th>
                  <th className="py-3 px-3">Account Status</th>
                  <th className="py-3 pl-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {vendorApplications.map((app) => {
                  const telHref = formatTelHref(app.contactNumber);
                  return (
                    <tr key={app.id} className="hover:bg-slate-50">
                      <td className="py-3.5 pr-3">
                        <p className="font-bold text-slate-900">
                          {app.applicantName}
                        </p>
                        {telHref ? (
                          <a
                            href={telHref}
                            className="inline-flex items-center gap-1 text-emerald-700 hover:underline mt-0.5"
                          >
                            <Phone className="w-3 h-3" aria-hidden="true" />
                            <span>{app.contactNumber}</span>
                          </a>
                        ) : (
                          <span className="text-slate-500">{app.contactNumber}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                          <Store className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          <span>{app.outletName}</span>
                        </p>
                        <p className="text-slate-500">{app.outletLocation}</p>
                      </td>
                      <td className="py-3.5 px-3 font-mono font-semibold text-slate-800">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          <span>
                            {app.assignedOutletId === 'unassigned'
                              ? 'Unassigned'
                              : app.assignedOutletId}
                          </span>
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <VendorAccountStatusIndicator status={app.status} compact />
                      </td>
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap space-x-2">
                        {app.status === 'approved' ? (
                          <button
                            type="button"
                            onClick={() => handleSuspend(app)}
                            className="px-3 py-1.5 font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleApprove(app)}
                            className="px-3 py-1.5 font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
                          >
                            Verify &amp; Assign
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => loginAsApplicationAccount(app.id)}
                          className="px-3 py-1.5 font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                        >
                          Open Account
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {adminTab === 'orders' && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Campus Orders &amp; Student Contact Directory
              </h2>
              <p className="text-xs text-slate-600">
                Includes student contact numbers for urgent counter pickup or delay calls.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <UserCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>{orders.length} total orders</span>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-3">Order</th>
                  <th className="py-3 px-3">Student &amp; Contact</th>
                  <th className="py-3 px-3">Outlet</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 pl-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {orders.map((order) => {
                  const telHref = formatTelHref(order.studentPhone);
                  return (
                    <tr key={order.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-3 font-mono font-bold text-slate-900">
                        #{order.orderNumber}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-900">
                          {order.studentName}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-slate-500">
                          {telHref ? (
                            <a
                              href={telHref}
                              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                            >
                              <Phone className="w-3 h-3" aria-hidden="true" />
                              <span>{order.studentPhone}</span>
                            </a>
                          ) : (
                            <span>No phone recorded</span>
                          )}
                          {order.studentRegNo && <span>· {order.studentRegNo}</span>}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {order.outletName}
                        <span className="block font-mono text-[11px] text-slate-400">
                          {order.outletId}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                        ₹{order.totalAmountInr}
                      </td>
                      <td className="py-3 pl-3">
                        <OrderStatusText status={order.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
