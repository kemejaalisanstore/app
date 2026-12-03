"use client";

import { useEffect, useRef, useState } from "react";

export interface ToastFeedback {
  type: "ok" | "err";
  text: string;
}

interface ToastBannerProps {
  feedback: ToastFeedback | null;
  onClose: () => void;
  durationMs?: number;
}

export function ToastBanner({
  feedback,
  onClose,
  durationMs,
}: ToastBannerProps) {
  const [rendered, setRendered] = useState<ToastFeedback | null>(feedback);
  const [visible, setVisible] = useState(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!feedback) {
      const hideTimer = setTimeout(() => {
        setVisible(false);
      }, 0);
      const clearTimer = setTimeout(() => {
        setRendered(null);
      }, 300);
      return () => {
        clearTimeout(hideTimer);
        clearTimeout(clearTimer);
      };
    }

    const mountTimer = setTimeout(() => {
      setRendered(feedback);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
    }, 0);

    const stayMs = durationMs ?? (feedback.type === "err" ? 4500 : 3200);
    const outTimer = setTimeout(() => {
      setVisible(false);
    }, stayMs);

    const closeTimer = setTimeout(() => {
      onCloseRef.current();
    }, stayMs + 320);

    return () => {
      clearTimeout(mountTimer);
      clearTimeout(outTimer);
      clearTimeout(closeTimer);
    };
  }, [feedback, durationMs]);

  if (!rendered) return null;

  const isOk = rendered.type === "ok";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-16 right-3 left-3 sm:left-auto sm:top-5 sm:right-5 z-[60] sm:w-full sm:max-w-sm pointer-events-auto transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible
          ? "translate-x-0 opacity-100"
          : "translate-x-[120%] opacity-0"
      }`}
    >
      <div
        className={`flex items-start gap-3 rounded-xl border bg-white px-4 py-3 shadow-lg ${
          isOk ? "border-emerald-200" : "border-rose-200"
        }`}
      >
        <span
          aria-hidden="true"
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
            isOk
              ? "bg-emerald-100 text-emerald-700"
              : "bg-rose-100 text-rose-700"
          }`}
        >
          {isOk ? (
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
            >
              <path
                d="M4.5 10.5L8.2 14.2L15.5 6.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
            >
              <path
                d="M10 6v4.5M10 14h.01"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </span>

        <p
          className={`flex-1 text-sm font-medium leading-snug ${
            isOk ? "text-zinc-900" : "text-rose-800"
          }`}
        >
          {rendered.text}
        </p>

        <button
          type="button"
          onClick={() => {
            setVisible(false);
            setTimeout(onClose, 280);
          }}
          aria-label="Tutup notifikasi"
          className="-mr-1 -mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer transition-colors"
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path
              d="M6 6l8 8M14 6l-8 8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
