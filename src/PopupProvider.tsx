import { createContext, useContext, useState, type ReactNode } from 'react';

import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  X,
  HelpCircle,
  LoaderCircle,
} from 'lucide-react';

type PopupType =
  | 'success'
  | 'error'
  | 'warning'
  | 'info'
  | 'confirm'
  | 'loading';

type PopupOptions = {
  type: PopupType;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
};

type PopupContextType = {
  showPopup: (options: PopupOptions) => void;
  showConfirm: (options: Omit<PopupOptions, 'type'>) => Promise<boolean>;
};

const PopupContext = createContext<PopupContextType | null>(null);

export function useNexoPopup() {
  const context = useContext(PopupContext);

  if (!context) {
    throw new Error('useNexoPopup must be used inside PopupProvider');
  }

  return context;
}

export function PopupProvider({ children }: { children: ReactNode }) {
  const [popup, setPopup] = useState<PopupOptions | null>(null);
  const [confirmResolver, setConfirmResolver] = useState<
    ((value: boolean) => void) | null
  >(null);

  function showPopup(options: PopupOptions) {
    setConfirmResolver(null);
    setPopup(options);
  }

  function showConfirm(options: Omit<PopupOptions, 'type'>) {
    return new Promise<boolean>((resolve) => {
      setConfirmResolver(() => resolve);
      setPopup({
        ...options,
        type: 'confirm',
      });
    });
  }

  function closePopup(result = false) {
    if (confirmResolver) {
      confirmResolver(result);
    }

    setPopup(null);
    setConfirmResolver(null);
  }

  const styles = {
    success: {
      icon: CheckCircle2,
      color: 'text-emerald-600',
      background: 'bg-emerald-50',
      button: 'bg-[#101D32] hover:bg-slate-700',
    },
    error: {
      icon: XCircle,
      color: 'text-red-600',
      background: 'bg-red-50',
      button: 'bg-red-600 hover:bg-red-700',
    },
    warning: {
      icon: AlertTriangle,
      color: 'text-amber-600',
      background: 'bg-amber-50',
      button: 'bg-[#101D32] hover:bg-slate-700',
    },
    info: {
      icon: Info,
      color: 'text-blue-600',
      background: 'bg-blue-50',
      button: 'bg-[#101D32] hover:bg-slate-700',
    },
    confirm: {
      icon: HelpCircle,
      color: 'text-[#8795A8]',
      background: 'bg-slate-100',
      button: 'bg-[#101D32] hover:bg-slate-700',
    },
    loading: {
      icon: LoaderCircle,
      color: 'text-[#8795A8]',
      background: 'bg-slate-100',
      button: 'bg-[#101D32]',
    },
  };

  const currentStyle = popup ? styles[popup.type] : null;
  const PopupIcon = currentStyle?.icon;

  return (
    <PopupContext.Provider value={{ showPopup, showConfirm }}>
      {children}

      {popup && currentStyle && PopupIcon && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#101D32]/60 px-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="nexo-popup-title"
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#101D32] font-bold text-white">
                  N
                </div>
                <div>
                  <p className="text-sm font-bold tracking-widest text-[#101D32]">
                    NEXO
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">
                    Business Management System
                  </p>
                </div>
              </div>

              {popup.type !== 'loading' && (
                <button
                  onClick={() => closePopup(false)}
                  aria-label="Close popup"
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={18} />
                </button>
              )}
            </div>

            <div className="px-7 py-8 text-center">
              <div
                className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full ${currentStyle.background}`}
              >
                <PopupIcon
                  size={34}
                  className={`${currentStyle.color} ${
                    popup.type === 'loading' ? 'animate-spin' : ''
                  }`}
                />
              </div>

              <h2
                id="nexo-popup-title"
                className="text-xl font-bold text-[#101D32]"
              >
                {popup.title}
              </h2>

              <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-500">
                {popup.message}
              </p>

              {popup.type !== 'loading' && (
                <div className="mt-8 flex justify-center gap-3">
                  {popup.type === 'confirm' && (
                    <button
                      onClick={() => closePopup(false)}
                      className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      {popup.cancelText || 'Cancel'}
                    </button>
                  )}

                  <button
                    onClick={() => closePopup(true)}
                    className={`rounded-lg px-6 py-2.5 text-sm font-semibold text-white transition ${currentStyle.button}`}
                  >
                    {popup.confirmText ||
                      (popup.type === 'confirm' ? 'Confirm' : 'Okay')}
                  </button>
                </div>
              )}
            </div>

            <div className="h-1 bg-[#101D32]" />
          </div>
        </div>
      )}
    </PopupContext.Provider>
  );
}
