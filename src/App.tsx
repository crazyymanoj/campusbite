import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { LoginScreen } from './components/auth/LoginScreen';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { OrderStatusToastContainer } from './components/common/OrderStatusToastContainer';
import { TopNav } from './components/common/TopNav';
import { ExploreFood } from './components/student/ExploreFood';
import { MyOrdersView } from './components/student/MyOrdersView';
import { OutletMenuView } from './components/student/OutletMenuView';
import { StudentHome } from './components/student/StudentHome';
import { StudentProfileView } from './components/student/StudentProfileView';
import { RushCapacityManager } from './components/vendor/RushCapacityManager';
import { VendorDashboard } from './components/vendor/VendorDashboard';
import { VendorMenuManager } from './components/vendor/VendorMenuManager';
import { VendorOrdersView } from './components/vendor/VendorOrdersView';
import { VendorSettingsView } from './components/vendor/VendorSettingsView';
import { VendorStatusGate } from './components/vendor/VendorStatusGate';
import { CampusBiteProvider, useCampusBite } from './context/CampusBiteContext';
import {
  canAccessAdminFeatures,
  canAccessVendorWorkspace,
} from './utils/authz';

function QuotaExceededBanner() {
  return (
    <div
      role="alert"
      className="sticky top-0 z-50 w-full bg-amber-50 border-b border-amber-300 px-4 py-2.5 text-xs text-amber-950 text-center"
    >
      Google Maps demo quota exceeded — please check the{' '}
      <a
        href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline hover:text-amber-800"
      >
        maps developer site
      </a>{' '}
      for quota limits and how to set up your own key.
    </div>
  );
}

function CampusBiteShell() {
  const {
    isLoggedIn,
    session,
    actor,
    outlets,
    studentTab,
    vendorTab,
    selectedOutletId,
    authzError,
    dismissAuthzError,
  } = useCampusBite();
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  if (!isLoggedIn) {
    return (
      <>
        {quotaExceeded && <QuotaExceededBanner />}
        <LoginScreen />
      </>
    );
  }

  const isVerifiedVendor =
    canAccessVendorWorkspace(actor) &&
    outlets.some((o) => o.id === session.vendorOutletId);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {quotaExceeded && <QuotaExceededBanner />}
      <TopNav />

      {authzError && (
        <div
          role="alert"
          className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4"
        >
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-900">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
              <span className="font-semibold">{authzError}</span>
            </div>
            <button
              type="button"
              onClick={dismissAuthzError}
              className="font-semibold text-red-800 hover:underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex-1">
        {session.role === 'admin' ? (
          canAccessAdminFeatures(actor) ? (
            <AdminDashboard />
          ) : null
        ) : session.role === 'vendor' ? (
          !isVerifiedVendor ? (
            <VendorStatusGate />
          ) : vendorTab === 'dashboard' ? (
            <VendorDashboard />
          ) : vendorTab === 'orders' ? (
            <VendorOrdersView />
          ) : vendorTab === 'rush' ? (
            <RushCapacityManager />
          ) : vendorTab === 'menu' ? (
            <VendorMenuManager />
          ) : (
            <VendorSettingsView />
          )
        ) : selectedOutletId ? (
          <OutletMenuView />
        ) : studentTab === 'home' ? (
          <StudentHome />
        ) : studentTab === 'explore' ? (
          <ExploreFood />
        ) : studentTab === 'orders' ? (
          <MyOrdersView />
        ) : (
          <StudentProfileView />
        )}
      </div>

      <OrderStatusToastContainer />

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            CampusBite · Verified Campus Food Discovery &amp; Shared Queue Management
          </span>
          <span>
            Role-protected prototype — student, vendor &amp; admin permissions enforced
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CampusBiteProvider>
        <CampusBiteShell />
      </CampusBiteProvider>
    </ErrorBoundary>
  );
}
