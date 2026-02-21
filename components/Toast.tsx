"use client";

import type { Toast as ToastData } from "@/hooks/useToast";

const typeStyles: Record<ToastData["type"], string> = {
  error: "border-error bg-red-50 text-error",
  info: "border-accent bg-amber-50 text-foreground",
  success: "border-connector bg-green-50 text-foreground",
};

interface ToastProps {
  toast: ToastData;
  onDismiss: (id: string) => void;
}

function ToastItem({ toast, onDismiss }: ToastProps) {
  return (
    <div
      role="alert"
      className={`flex items-center gap-3 rounded-lg border-l-4 px-4 py-3 shadow-sm ${typeStyles[toast.type]}`}
    >
      <p className="flex-1 text-sm">{toast.message}</p>
      <button
        onClick={() => onDismiss(toast.id)}
        className="text-text-muted hover:text-foreground"
        aria-label="Dismiss"
      >
        &times;
      </button>
    </div>
  );
}

interface ToastContainerProps {
  toasts: ToastData[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed right-4 top-4 z-50 flex w-80 flex-col gap-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
