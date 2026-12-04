
import { createContext, useContext, useState, type ReactNode } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
  Loader2,
} from 'lucide-react';

type PopupType = 'success' | 'error' | 'warning' | 'info' | 'loading';

type PopupOptions = {
  title: string;
  message: string;
  type?: PopupType;
  buttonText?: string;
};

type PopupContextType = {
  showPopup: (options: PopupOptions) => void;
  closePopup: () => void;
};

const PopupContext = createContext<PopupContextType | null>(null);

const SYSTEM_LOGO_URL =
  'https://etvzjdtkznopwbntttmr.supabase.co/storage/v1/object/public/system%20logo/TwinTech%20Circular%20Monogram%20Logo.png';

export function NexoPopupProvider({ children }: { children: ReactNode }) {
  const [popup, setPopup] = useState<PopupOptions | null>(null);

  function showPopup(options: PopupOptions) {
    setPopup(options);
  }

  function closePopup() {
    setPopup(null);
  }

  const styles = {
    success: {
      icon: CheckCircle2,
      color: 'text-emerald-600',
      background: 'bg-emerald-50',
    },
    error: {
      icon: AlertCircle,
      color: 'text-red-600',
      background: 'bg-red-50',
    },
    warning: {
      icon: AlertTriangle,
      color: 'text-amber-600',
      background: 'bg-amber-50',
    },
    info: {
      icon: Info,
      color: 'text-blue-600',
      background: 'bg-blue-50',
    },
    loading: {
      icon: Loader2,
      color: 'text-[#101D32]',
      background: 'bg-slate-100',
    },
  };

  const type = popup?.type || 'info';
  const style = styles[type];
  const Icon = style.icon;

  return (
    <PopupContext.Provider value={{ showPopup, closePopup }}>
      {children}

      {popup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#07111f]/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <img
                  src={SYSTEM_LOGO_URL}
                  alt="TwinTech Digital"
                  className="h-10 w-10 rounded-lg object-contain"
                />

                <div>
                  <p className="text-sm font-bold tracking-wide text-[#101D32]">
                    TwinTech Digital
                  </p>
                  <p className="text-[10px] tracking-wider text-slate-400">
                    TECHNOLOGY BEYOND LIMITS.
                  </p>
                </div>
              </div>

              {type !== 'loading' && (
                <button
                  onClick={closePopup}
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close popup"
                >
                  <X size={18} />
                </button>
              )}
            </div>

            <div className="px-7 pb-6 pt-7 text-center">
              <div
                className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${style.background}`}
              >
                <Icon
                  size={34}
                  className={`${style.color} ${
                    type === 'loading' ? 'animate-spin' : ''
                  }`}
                />
              </div>

              <h2 className="text-xl font-bold text-[#101D32]">
                {popup.title}
              </h2>

              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-500">
                {popup.message}
              </p>

              {type !== 'loading' && (
                <button
                  onClick={closePopup}
                  autoFocus
                  className="mt-7 w-full rounded-xl bg-[#101D32] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 transition hover:bg-[#243b5c] active:scale-[0.98]"
                >
                  {popup.buttonText || 'Continue'}
                </button>
              )}
            </div>

            <div className="h-1 bg-[#101D32]" />
          </div>
        </div>
      )}
    </PopupContext.Provider>
  );
}

export function useNexoPopup() {
  const context = useContext(PopupContext);

  if (!context) {
    throw new Error('useNexoPopup must be used inside NexoPopupProvider');
  }

  return context;
}
