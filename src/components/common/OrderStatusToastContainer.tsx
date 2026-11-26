import { Bell, CheckCircle2, PackageCheck, X } from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';

export function OrderStatusToastContainer() {
  const {
    session,
    statusToasts,
    dismissStatusToast,
    setStudentTab,
    closeOutletMenu,
  } = useCampusBite();

  if (session.role !== 'student' || statusToasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Order status notifications"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-40 flex flex-col gap-3 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
    >
      {statusToasts.map((toast) => {
        const isReady = toast.newStatus === 'Ready for Pickup';
        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto bg-white border border-slate-200 rounded-xl shadow-lg p-4 flex items-start gap-3"
          >
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                isReady
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 text-white'
              }`}
            >
              {isReady ? (
                <PackageCheck className="w-4 h-4" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold text-slate-900 leading-snug">
                  {toast.title}
                </p>
                <button
                  type="button"
                  onClick={() => dismissStatusToast(toast.id)}
                  aria-label={`Dismiss notification for #${toast.orderNumber}`}
                  className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {toast.message}
              </p>
              <div className="mt-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    closeOutletMenu();
                    setStudentTab('orders');
                    dismissStatusToast(toast.id);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                >
                  <Bell className="w-3 h-3" aria-hidden="true" />
                  <span>Track Order</span>
                </button>
                <button
                  type="button"
                  onClick={() => dismissStatusToast(toast.id)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
