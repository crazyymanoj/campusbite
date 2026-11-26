import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Heart,
  History,
  LogOut,
  Phone,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Store,
} from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import { CAMPUS_LOCATIONS, DEMO_ACCOUNTS } from '../../data/seedData';
import { isValidContactPhone, validateStudentRegistration } from '../../utils/authz';
import {
  extractFavoriteItems,
  getCompletedOrdersFromStorage,
} from '../../utils/orderHistory';

type ProfileTab = 'preferences' | 'history';

export function StudentProfileView() {
  const {
    authUser,
    authBusy,
    authError,
    session,
    menuItems,
    orders,
    reorderBanner,
    clearReorderBanner,
    signInWithGoogle,
    updateStudentContext,
    submitVendorApplication,
    switchDemoAccount,
    reorderOrder,
    reorderFavoriteItem,
    logout,
    resetDemoData,
    setStudentTab,
  } = useCampusBite();

  const [activeTab, setActiveTab] = useState<ProfileTab>('preferences');

  // Editable Student Contact Details state
  const [contactName, setContactName] = useState(session.name);
  const [contactPhone, setContactPhone] = useState(session.phone);
  const [contactRegNo, setContactRegNo] = useState(session.studentRegNo || '');
  const [contactSaved, setContactSaved] = useState(false);
  const [contactError, setContactError] = useState('');

  // Vendor Application state (always defaults to PENDING verification)
  const [showVendorAppForm, setShowVendorAppForm] = useState(false);
  const [appName, setAppName] = useState(session.name);
  const [appPhone, setAppPhone] = useState(session.phone);
  const [appOutletName, setAppOutletName] = useState('');
  const [appOutletLocation, setAppOutletLocation] = useState('');
  const [appDetails, setAppDetails] = useState('');
  const [appError, setAppError] = useState('');

  const completedOrders = useMemo(
    () => getCompletedOrdersFromStorage(orders, session.name),
    [orders, session.name]
  );

  const favoriteItems = useMemo(
    () => extractFavoriteItems(completedOrders, menuItems).slice(0, 4),
    [completedOrders, menuItems]
  );

  const handleSaveStudentContact = (e: React.FormEvent) => {
    e.preventDefault();
    setContactSaved(false);
    const check = validateStudentRegistration({
      name: contactName,
      phone: contactPhone,
    });
    if (!check.ok) {
      setContactError(check.error || 'Enter a valid student name and phone.');
      return;
    }
    setContactError('');
    updateStudentContext({
      name: contactName.trim(),
      phone: check.normalizedPhone,
      studentRegNo: contactRegNo.trim(),
    });
    setContactPhone(check.normalizedPhone);
    setContactSaved(true);
  };

  const handleSubmitVendorApplication = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitVendorApplication(
      {
        applicantName: appName,
        contactNumber: appPhone,
        outletName: appOutletName,
        outletLocation: appOutletLocation,
        businessDetails: appDetails,
      },
      { switchToPendingView: true }
    );
    if (!res.ok) {
      setAppError(res.error || 'Please complete all vendor application fields.');
      return;
    }
    setAppError('');
    setShowVendorAppForm(false);
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Student Profile &amp; Contact Details
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Keep your phone number updated so vendors can reach you about orders, or
            re-order completed campus meals in one click.
          </p>
        </div>

        {/* Profile Sub-Tabs */}
        <div
          role="tablist"
          aria-label="Student profile sections"
          className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start shrink-0"
        >
          <button
            type="button"
            role="tab"
            id="tab-preferences"
            aria-selected={activeTab === 'preferences'}
            onClick={() => {
              clearReorderBanner();
              setActiveTab('preferences');
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'preferences'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Profile &amp; Contact</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-order-history"
            aria-selected={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'history'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Order History ({completedOrders.length})</span>
          </button>
        </div>
      </div>

      {reorderBanner && reorderBanner.type === 'error' && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <p className="font-medium">{reorderBanner.text}</p>
          </div>
          <button
            type="button"
            onClick={clearReorderBanner}
            className="text-xs font-semibold text-amber-800 hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'preferences' ? (
        <>
          {/* Student Contact Details Card (so vendors/admins can call student) */}
          <section
            aria-labelledby="tab-preferences"
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs text-slate-500">
                  {authUser ? 'Signed in with Google' : 'Student Account'}
                </p>
                <p className="text-lg font-bold text-slate-900">{session.name}</p>
                <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>
                    {isValidContactPhone(session.phone)
                      ? session.phone
                      : 'Add contact phone below'}
                  </span>
                  {session.studentRegNo && <span>· {session.studentRegNo}</span>}
                </p>
              </div>

              {authUser ? (
                <span className="text-xs font-semibold text-emerald-700">
                  Synced to Firestore
                </span>
              ) : (
                <div className="flex flex-col sm:items-end gap-1">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void signInWithGoogle('student')}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {authBusy ? 'Connecting...' : 'Sync with Google Sign-In'}
                  </button>
                  {authError && (
                    <span className="text-xs text-red-600">{authError}</span>
                  )}
                </div>
              )}
            </div>

            <form onSubmit={handleSaveStudentContact} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="profile-student-name"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Student Full Name
                  </label>
                  <input
                    id="profile-student-name"
                    type="text"
                    value={contactName}
                    onChange={(e) => {
                      setContactName(e.target.value);
                      setContactSaved(false);
                    }}
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-student-phone"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Student Contact Number
                  </label>
                  <input
                    id="profile-student-phone"
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => {
                      setContactPhone(e.target.value);
                      setContactSaved(false);
                    }}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-student-reg"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Reg. No. / Hostel or Block
                  </label>
                  <input
                    id="profile-student-reg"
                    type="text"
                    value={contactRegNo}
                    onChange={(e) => {
                      setContactRegNo(e.target.value);
                      setContactSaved(false);
                    }}
                    placeholder="e.g. Reg. 12204518 · BH-1"
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {contactError && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {contactError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Your phone number is attached to placed orders so verified vendors
                  can call you if an item runs out or pickup is delayed.
                </p>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer shrink-0"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{contactSaved ? 'Saved' : 'Save Contact Details'}</span>
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              <div>
                <label
                  htmlFor="profile-location"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Default Campus Location
                </label>
                <select
                  id="profile-location"
                  value={session.locationId}
                  onChange={(e) =>
                    updateStudentContext({ locationId: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {CAMPUS_LOCATIONS.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="profile-break"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Default Break Window (minutes)
                </label>
                <input
                  id="profile-break"
                  type="number"
                  min={5}
                  max={90}
                  value={session.breakMinutes}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!Number.isNaN(v) && v >= 5 && v <= 90) {
                      updateStudentContext({ breakMinutes: v });
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </section>

          {/* Apply to become a Verified Vendor */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Store className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>Want to Operate a Campus Food Outlet?</span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Students cannot access vendor consoles directly. Submit an outlet
                  application (starts as <strong>Pending Verification</strong>) for
                  administrator approval.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowVendorAppForm((v) => !v)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
              >
                {showVendorAppForm ? 'Close Application' : 'Apply as Vendor'}
              </button>
            </div>

            {showVendorAppForm && (
              <form
                onSubmit={handleSubmitVendorApplication}
                className="pt-4 border-t border-slate-100 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="profile-vendor-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Applicant Full Name
                    </label>
                    <input
                      id="profile-vendor-name"
                      type="text"
                      required
                      value={appName}
                      onChange={(e) => setAppName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-vendor-phone"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Contact Number
                    </label>
                    <input
                      id="profile-vendor-phone"
                      type="tel"
                      required
                      value={appPhone}
                      onChange={(e) => setAppPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-vendor-outlet"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Outlet Name
                    </label>
                    <input
                      id="profile-vendor-outlet"
                      type="text"
                      required
                      value={appOutletName}
                      onChange={(e) => setAppOutletName(e.target.value)}
                      placeholder="e.g. Library Brew Stall"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-vendor-location"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Outlet Location
                    </label>
                    <input
                      id="profile-vendor-location"
                      type="text"
                      required
                      value={appOutletLocation}
                      onChange={(e) => setAppOutletLocation(e.target.value)}
                      placeholder="e.g. Block 34 Plaza · Kiosk 4"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="profile-vendor-details"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Business Details
                    </label>
                    <textarea
                      id="profile-vendor-details"
                      rows={2}
                      required
                      value={appDetails}
                      onChange={(e) => setAppDetails(e.target.value)}
                      placeholder="Menu overview, hourly prep capacity, campus stall license"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                {appError && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {appError}
                  </p>
                )}

                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
                >
                  Submit Application (Status: Pending Verification)
                </button>
              </form>
            )}
          </section>

          {/* Clearly Labelled Demo Account Switcher */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-slate-700" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900">
                Demo Accounts &amp; Session Controls
              </h2>
            </div>
            <p className="text-xs text-slate-600">
              Switch between clearly labelled demo accounts to verify Admin
              approval, Approved Vendor outlet isolation, and Pending Verification
              locks.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {DEMO_ACCOUNTS.filter((d) => d.role !== 'student').map((preset) => (
                <button
                  key={preset.accountId}
                  type="button"
                  onClick={() => switchDemoAccount(preset.accountId)}
                  className="flex items-center justify-between gap-2 px-4 py-3 text-left rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {preset.label}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {preset.description}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 shrink-0">
                    {preset.badgeLabel}
                  </span>
                </button>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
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
        </>
      ) : (
        <div role="tabpanel" aria-labelledby="tab-order-history" className="space-y-6">
          {/* Quick 1-click Favorite Items */}
          {favoriteItems.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <h2 className="text-base font-bold text-slate-900">
                    Favorite Quick Re-orders
                  </h2>
                </div>
                <span className="text-xs text-slate-500">
                  From completed orders
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {favoriteItems.map((fav) => (
                  <div
                    key={fav.menuItemId}
                    className="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {fav.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {fav.outletName} · Ordered {fav.totalQuantity}× ·{' '}
                        <span className="font-mono">₹{fav.lastPriceInr}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!fav.currentlyAvailable}
                      onClick={() => reorderFavoriteItem(fav)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                        fav.currentlyAvailable
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {fav.currentlyAvailable ? 'Re-order' : 'Sold Out'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Completed Orders List */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Completed Orders ({completedOrders.length})
              </h2>
              <span className="text-xs text-slate-500">
                Saved in local storage{authUser ? ' & Firestore' : ''}
              </span>
            </div>

            {completedOrders.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-900">
                  No completed orders yet
                </p>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  Once a vendor marks one of your pre-orders as Collected, it will
                  appear here for instant 1-click re-ordering.
                </p>
                <button
                  type="button"
                  onClick={() => setStudentTab('home')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Browse Outlets
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {completedOrders.map((order) => {
                  const isMine = order.studentName === session.name;
                  return (
                    <article
                      key={order.id}
                      className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className="font-mono font-bold text-slate-800">
                            #{order.orderNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">
                            {order.outletName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isMine ? 'Your order' : `Campus sample (${order.studentName})`}
                          </span>
                        </div>

                        <h3 className="text-sm sm:text-base font-bold text-slate-900">
                          {order.items
                            .map((item) => `${item.quantity}× ${item.name}`)
                            .join(', ')}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{order.estimatedPickupLabel || order.updatedAt}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-slate-700 tabular-nums">
                            ₹{order.totalAmountInr}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {order.paymentMethod === 'pay_at_pickup'
                              ? 'Pay at Pickup'
                              : 'Demo UPI'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => reorderOrder(order)}
                        aria-label={`Re-order #${order.orderNumber} from ${order.outletName}`}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Re-order</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
