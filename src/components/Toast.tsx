"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { Alert } from "@instructure/ui";

type Variant = "success" | "info" | "warning" | "error";
const ToastContext = createContext<(message: string, variant?: Variant) => void>(() => {});
export const useToast = () => useContext(ToastContext);

// Corner messages that go away by themselves, like Canvas flash alerts.
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string; variant: Variant }[]>([]);
  const show = useCallback((message: string, variant: Variant = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, variant }]);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div style={{ position: "fixed", top: 12, right: 12, zIndex: 10000, width: 340 }}>
        {toasts.map((t) => (
          <Alert key={t.id} variant={t.variant} margin="0 0 x-small" timeout={5000} transition="fade" onDismiss={() => setToasts((all) => all.filter((x) => x.id !== t.id))} renderCloseButtonLabel="Close">
            {t.message}
          </Alert>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
