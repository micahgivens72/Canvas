"use client";

import { useState, useCallback, useRef } from "react";

export type ToastType = "error" | "info" | "success";

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
}

const AUTO_DISMISS_MS = 5000;

export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counterRef = useRef(0);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (type: ToastType, message: string) => {
      const id = `toast-${++counterRef.current}`;
      const toast: Toast = { id, type, message };
      setToasts((prev) => [...prev, toast]);

      setTimeout(() => removeToast(id), AUTO_DISMISS_MS);

      return id;
    },
    [removeToast]
  );

  return { toasts, addToast, removeToast };
}
