import React, { useState } from 'react';
import {
  Ban,
  Clock,
  Lock,
  LogOut,
  Phone,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import { formatTelHref } from '../../utils/authz';
import { VendorAccountStatusIndicator } from '../common/StatusIndicators';

export function VendorStatusGate() {
  const {
    session,
    vendorApplications,
    submitVendorApplication,
    switchDemoAccount,
    logout,
  } = useCampusBite();

  const application = vendorApplications.find(
    (a) =>
      (session.vendorApplicationId && a.id === session.vendorApplicationId) ||
      a.applicantUid === session.accountId
  );

  const status = application?.status ?? session.vendorStatus;
  const [reapplyOpen, setReapplyOpen] = useState(false);
  const [applicantName, setApplicantName] = useState(
    application?.applicantName || session.name
  );
  const [contactNumber, setContactNumber] = useState(
    application?.contactNumber || session.phone
  );
  const [outletName, setOutletName] = useState(application?.outletName || '');
  const [outletLocation, setOutletLocation] = useState(
    application?.outletLocation || ''
  );
  const [businessDetails, setBusinessDetails] = useState(
    application?.businessDetails || ''
  );
  const [formError, setFormError] = useState('');

  const handleReapply = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitVendorApplication(
      {
        applicantName,
        contactNumber,
        outletName,
        outletLocation,
        businessDetails,
      },
      { switchToPendingView: true }
    );
    if (!res.ok) {
      setFormError(res.error || 'Please check all required vendor fields.');
      return;
    }
    setFormError('');
    setReapplyOpen(false);
  };

  const telHref = formatTelHref(application?.contactNumber || session.phone);

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
              {status === 'suspended' ? (
                <Ban className="w-5 h-5 text-slate-700" aria-hidden="true" />
              ) : status === 'rejected' ? (
                <XCircle className="w-5 h-5 text-red-600" aria-hidden="true" />
              ) : (
                <Clock className="w-5 h-5 text-amber-600" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                Vendor Verification Portal
              </p>
              <h1 className="mt-0.5 text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {application?.outletName || 'Vendor Outlet Application'}
              </h1>
              <p className="mt-1 text-xs text-slate-600">
                Applicant: <strong>{application?.applicantName || session.name}</strong>
              </p>
            </div>
          </div>

          <VendorAccountStatusIndicator status={status} />
        </div>

        {/* Locked Feature Notice */}
        <div
          role="status"
          className={`p-4 rounded-xl border flex items-start gap-3 text-xs leading-relaxed ${
            status === 'rejected'
              ? 'bg-red-50 border-red-200 text-red-900'
              : status === 'suspended'
                ? 'bg-slate-100 border-slate-300 text-slate-800'
                : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-bold">
              {status === 'pending' &&
                'Application Pending Administrator Review'}
              {status === 'rejected' &&
                'Vendor Application Declined — Outlet Access Locked'}
              {status === 'suspended' &&
                'Vendor Account Suspended — Counter Management Disabled'}
            </p>
            <p>
              {status === 'pending' &&
                'Only Verified vendors approved by a CampusBite Administrator with a unique assigned outlet ID can manage orders, menu items, prices, availability, preparation capacity, or pickup slots.'}
              {status === 'rejected' &&
                'Your vendor application was rejected during verification. You cannot create or modify any outlet menu, prices, or capacity until a revised application is approved.'}
              {status === 'suspended' &&
                'An administrator has suspended this vendor account. All counter operations and outlet edits are blocked until reactivated.'}
            </p>
            {application?.reviewNote && (
              <p className="pt-1 font-medium">
                Admin note: {application.reviewNote}
              </p>
            )}
          </div>
        </div>

        {/* Submitted Application Summary */}
        {application && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
            <div>
              <p className="text-slate-500">Contact Number</p>
              <div className="mt-0.5 flex items-center gap-2 font-semibold text-slate-900">
                <span>{application.contactNumber}</span>
                {telHref && (
                  <a
                    href={telHref}
                    className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                  >
                    <Phone className="w-3 h-3" aria-hidden="true" />
                    <span>Call</span>
                  </a>
                )}
              </div>
            </div>
            <div>
              <p className="text-slate-500">Proposed Outlet Location</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {application.outletLocation}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Assigned Outlet ID</p>
              <p className="mt-0.5 font-mono font-semibold text-slate-900">
                {application.assignedOutletId === 'unassigned'
                  ? 'Not assigned yet'
                  : application.assignedOutletId}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Submitted / Updated</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {application.updatedAt}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-slate-500">Business Details</p>
              <p className="mt-0.5 text-slate-800">{application.businessDetails}</p>
            </div>
          </div>
        )}

        {/* Re-apply form for Rejected applicants */}
        {status === 'rejected' && reapplyOpen && (
          <form
            onSubmit={handleReapply}
            className="border border-slate-200 rounded-xl p-5 space-y-4 bg-slate-50"
          >
            <h2 className="text-sm font-bold text-slate-900">
              Submit Revised Vendor Application (Defaults to Pending)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Your Name
                </label>
                <input
                  type="text"
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contact Number
                </label>
                <input
                  type="tel"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Outlet Name
                </label>
                <input
                  type="text"
                  value={outletName}
                  onChange={(e) => setOutletName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Outlet Location
                </label>
                <input
                  type="text"
                  value={outletLocation}
                  onChange={(e) => setOutletLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business Details
                </label>
                <textarea
                  rows={2}
                  value={businessDetails}
                  onChange={(e) => setBusinessDetails(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            {formError && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {formError}
              </p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Resubmit for Verification
              </button>
              <button
                type="button"
                onClick={() => setReapplyOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Helpful Prototype Actions */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {status === 'rejected' && !reapplyOpen && (
              <button
                type="button"
                onClick={() => setReapplyOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Submit Updated Application</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => switchDemoAccount('demo-admin')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Demo Admin to Review</span>
            </button>

            <button
              type="button"
              onClick={() => switchDemoAccount('demo-student')}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
            >
              Switch to Demo Student
            </button>
          </div>

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </section>
    </main>
  );
}
