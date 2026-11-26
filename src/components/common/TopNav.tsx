import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import { DEMO_ACCOUNTS } from '../../data/seedData';
import type { AdminTab, StudentTab, VendorTab } from '../../types/campus';
import {
  canAccessAdminFeatures,
  canAccessVendorWorkspace,
} from '../../utils/authz';
import { BrandLogo } from './BrandLogo';
import { VendorAccountStatusIndicator } from './StatusIndicators';

const STUDENT_NAV: { id: StudentTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'explore', label: 'Explore Food' },
  { id: 'orders', label: 'My Orders' },
  { id: 'profile', label: 'Profile' },
];

const VENDOR_NAV: { id: VendorTab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'orders', label: 'Orders' },
  { id: 'rush', label: 'Rush Manager' },
  { id: 'menu', label: 'Menu' },
  { id: 'settings', label: 'Settings' },
];

const ADMIN_NAV: { id: AdminTab; label: string }[] = [
  { id: 'applications', label: 'Applications' },
  { id: 'vendors', label: 'Vendors & Outlets' },
  { id: 'orders', label: 'Orders & Contacts' },
];

export function TopNav() {
  const {
    session,
    actor,
    studentTab,
    vendorTab,
    adminTab,
    setStudentTab,
    setVendorTab,
    setAdminTab,
    closeOutletMenu,
    switchDemoAccount,
    loginAsApplicationAccount,
    logout,
    orders,
    vendorApplications,
  } = useCampusBite();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [accountMenuOpen]);

  const isStudent = session.role === 'student';
  const isVerifiedVendor = canAccessVendorWorkspace(actor);
  const isAdmin = canAccessAdminFeatures(actor);

  const pendingVendorOrders = isVerifiedVendor
    ? orders.filter(
        (o) =>
          o.outletId === session.vendorOutletId &&
          o.status === 'Pending Vendor Confirmation'
      ).length
    : 0;

  const activeStudentOrders = isStudent
    ? orders.filter(
        (o) =>
          o.studentName === session.name &&
          o.status !== 'Collected' &&
          o.status !== 'Rejected'
      ).length
    : 0;

  const pendingAppsCount = isAdmin
    ? vendorApplications.filter((a) => a.status === 'pending').length
    : 0;

  // Include non-seed custom applications so user can easily inspect newly applied accounts
  const demoIds = new Set(DEMO_ACCOUNTS.map((d) => d.vendorApplicationId).filter(Boolean));
  const customApps = vendorApplications.filter((a) => !demoIds.has(a.id)).slice(0, 4);

  const handleStudentNav = (tab: StudentTab) => {
    closeOutletMenu();
    setStudentTab(tab);
    setMobileOpen(false);
  };

  const handleVendorNav = (tab: VendorTab) => {
    setVendorTab(tab);
    setMobileOpen(false);
  };

  const handleAdminNav = (tab: AdminTab) => {
    setAdminTab(tab);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => {
            if (isStudent) handleStudentNav('home');
            else if (isAdmin) handleAdminNav('applications');
            else if (isVerifiedVendor) handleVendorNav('dashboard');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 rounded cursor-pointer"
        >
          <BrandLogo size="md" />
          <span>CampusBite</span>
        </button>

        {/* Zone 2: Strictly scoped role navigation */}
        <nav
          aria-label={
            isStudent
              ? 'Student navigation'
              : isAdmin
                ? 'Admin navigation'
                : 'Vendor navigation'
          }
          className="hidden md:flex items-center gap-7"
        >
          {isStudent &&
            STUDENT_NAV.map((item) => {
              const active = studentTab === item.id;
              const countSuffix =
                item.id === 'orders' && activeStudentOrders > 0
                  ? ` (${activeStudentOrders})`
                  : '';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleStudentNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'text-slate-900 border-emerald-600 font-semibold'
                      : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                  {countSuffix}
                </button>
              );
            })}

          {session.role === 'vendor' && isVerifiedVendor &&
            VENDOR_NAV.map((item) => {
              const active = vendorTab === item.id;
              const countSuffix =
                item.id === 'orders' && pendingVendorOrders > 0
                  ? ` (${pendingVendorOrders})`
                  : '';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleVendorNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'text-slate-900 border-emerald-600 font-semibold'
                      : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                  {countSuffix}
                </button>
              );
            })}

          {session.role === 'vendor' && !isVerifiedVendor && (
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>Vendor Verification Status:</span>
              <VendorAccountStatusIndicator status={session.vendorStatus} compact />
            </div>
          )}

          {isAdmin &&
            ADMIN_NAV.map((item) => {
              const active = adminTab === item.id;
              const countSuffix =
                item.id === 'applications' && pendingAppsCount > 0
                  ? ` (${pendingAppsCount})`
                  : '';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAdminNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'text-slate-900 border-emerald-600 font-semibold'
                      : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                  {countSuffix}
                </button>
              );
            })}
        </nav>

        {/* Zone 3: Current role/status indicator + Clearly Labelled Demo Account Switcher */}
        <div className="flex items-center gap-2.5 shrink-0" ref={menuRef}>
          {session.role === 'vendor' && (
            <div className="hidden sm:block">
              <VendorAccountStatusIndicator status={session.vendorStatus} compact />
            </div>
          )}

          {isAdmin && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-900 text-white">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admin</span>
            </span>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((v) => !v)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>
                {isAdmin
                  ? 'Demo Admin'
                  : session.role === 'vendor'
                    ? 'Vendor Account'
                    : 'Demo Accounts'}
              </span>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                aria-label="Demo accounts and sign out"
                className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-xl p-2 z-50 space-y-1"
              >
                <div className="px-3 py-2 border-b border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Active Session
                  </p>
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {session.name} ({session.role})
                  </p>
                  {session.role === 'vendor' && (
                    <p className="text-[11px] font-mono text-slate-500">
                      Outlet ID: {session.vendorOutletId}
                    </p>
                  )}
                </div>

                <p className="px-3 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Switch Demo Account
                </p>

                {DEMO_ACCOUNTS.map((preset) => {
                  const isCurrent = session.accountId === preset.accountId;
                  return (
                    <button
                      key={preset.accountId}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        switchDemoAccount(preset.accountId);
                        setAccountMenuOpen(false);
                      }}
                      className={`w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-emerald-50 text-emerald-950 font-semibold'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="truncate">{preset.label}</span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                        {preset.badgeLabel}
                      </span>
                    </button>
                  );
                })}

                {customApps.length > 0 && (
                  <>
                    <p className="px-3 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Submitted Applications
                    </p>
                    {customApps.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          loginAsApplicationAccount(app.id);
                          setAccountMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2 text-xs hover:bg-slate-50 text-slate-700 cursor-pointer"
                      >
                        <span className="truncate">
                          {app.outletName} ({app.applicantName})
                        </span>
                        <VendorAccountStatusIndicator status={app.status} compact />
                      </button>
                    ))}
                  </>
                )}

                <div className="pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      logout();
                    }}
                    className="w-full px-3 py-2 rounded-lg text-left flex items-center gap-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Log Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {(isStudent || isVerifiedVendor || isAdmin) && (
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {mobileOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-1"
        >
          {isStudent &&
            STUDENT_NAV.map((item) => {
              const active = studentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleStudentNav(item.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-slate-100 text-slate-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                  {item.id === 'orders' && activeStudentOrders > 0
                    ? ` (${activeStudentOrders})`
                    : ''}
                </button>
              );
            })}

          {session.role === 'vendor' && isVerifiedVendor &&
            VENDOR_NAV.map((item) => {
              const active = vendorTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleVendorNav(item.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-slate-100 text-slate-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                  {item.id === 'orders' && pendingVendorOrders > 0
                    ? ` (${pendingVendorOrders})`
                    : ''}
                </button>
              );
            })}

          {isAdmin &&
            ADMIN_NAV.map((item) => {
              const active = adminTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAdminNav(item.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-slate-100 text-slate-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                  {item.id === 'applications' && pendingAppsCount > 0
                    ? ` (${pendingAppsCount})`
                    : ''}
                </button>
              );
            })}
        </nav>
      )}
    </header>
  );
}
