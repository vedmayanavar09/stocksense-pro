"use client";

import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

interface TooltipProps {
  content: string;
  children: React.ReactElement<Record<string, unknown>>;
  side?: "top" | "bottom";
  align?: "center" | "start" | "end";
  delayMs?: number;
}

const VIEWPORT_MARGIN = 12;
const TRIGGER_GAP = 8;

export function Tooltip({
  content,
  children,
  side = "top",
  align = "center",
  delayMs = 250,
}: TooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();

  function clearTimer() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function scheduleOpen(delay: number) {
    clearTimer();
    timerRef.current = setTimeout(() => {
      setOpen(true);
      timerRef.current = null;
    }, delay);
  }

  function closeNow() {
    clearTimer();
    setOpen(false);
    setCoords(null);
  }

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const tipEl = tooltipRef.current;
    if (!triggerEl || !tipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left: number;
    if (align === "start") {
      left = triggerRect.left;
    } else if (align === "end") {
      left = triggerRect.right - tipRect.width;
    } else {
      left = triggerRect.left + triggerRect.width / 2 - tipRect.width / 2;
    }
    const maxLeft = Math.max(VIEWPORT_MARGIN, vw - tipRect.width - VIEWPORT_MARGIN);
    left = Math.min(Math.max(VIEWPORT_MARGIN, left), maxLeft);

    let top =
      side === "bottom"
        ? triggerRect.bottom + TRIGGER_GAP
        : triggerRect.top - tipRect.height - TRIGGER_GAP;

    if (
      side === "top" &&
      top < VIEWPORT_MARGIN &&
      triggerRect.bottom + TRIGGER_GAP + tipRect.height <= vh - VIEWPORT_MARGIN
    ) {
      top = triggerRect.bottom + TRIGGER_GAP;
    } else if (
      side === "bottom" &&
      top + tipRect.height > vh - VIEWPORT_MARGIN &&
      triggerRect.top - TRIGGER_GAP - tipRect.height >= VIEWPORT_MARGIN
    ) {
      top = triggerRect.top - TRIGGER_GAP - tipRect.height;
    }

    const maxTop = Math.max(VIEWPORT_MARGIN, vh - tipRect.height - VIEWPORT_MARGIN);
    top = Math.min(Math.max(VIEWPORT_MARGIN, top), maxTop);

    setCoords({ top, left });
  }, [align, side]);

  useEffect(() => {
    return () => clearTimer();
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, content, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeNow();
    };
    const onReposition = () => updatePosition();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open, updatePosition]);

  const trigger = isValidElement(children)
    ? cloneElement(children, {
        "aria-describedby": open ? tooltipId : undefined,
        onMouseEnter: (event: React.MouseEvent) => {
          const orig = children.props.onMouseEnter as ((e: React.MouseEvent) => void) | undefined;
          orig?.(event);
          scheduleOpen(delayMs);
        },
        onMouseLeave: (event: React.MouseEvent) => {
          const orig = children.props.onMouseLeave as ((e: React.MouseEvent) => void) | undefined;
          orig?.(event);
          closeNow();
        },
        onFocus: (event: React.FocusEvent) => {
          const orig = children.props.onFocus as ((e: React.FocusEvent) => void) | undefined;
          orig?.(event);
          scheduleOpen(delayMs);
        },
        onBlur: (event: React.FocusEvent) => {
          const orig = children.props.onBlur as ((e: React.FocusEvent) => void) | undefined;
          orig?.(event);
          closeNow();
        },
      })
    : children;

  const portalBubble =
    open && typeof document !== "undefined"
      ? createPortal(
          <span
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={{
              top: coords ? `${coords.top}px` : "-9999px",
              left: coords ? `${coords.left}px` : "-9999px",
              visibility: coords ? "visible" : "hidden",
            }}
            className="animate-ss-pop pointer-events-none fixed z-50 w-max max-w-[240px] rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-slate-50 shadow-lg dark:border-slate-200 dark:bg-slate-100 dark:text-slate-900"
          >
            {content}
          </span>,
          document.body,
        )
      : null;

  return (
    <span ref={triggerRef} className="inline-flex items-center">
      {trigger}
      {portalBubble}
    </span>
  );
}

interface HeaderTooltipProps {
  label: string;
  tip: string;
  align?: "center" | "start" | "end";
}

export function HeaderTooltip({ label, tip, align = "center" }: HeaderTooltipProps) {
  return (
    <Tooltip content={tip} side="bottom" align={align}>
      <button
        type="button"
        className="cursor-help rounded px-0.5 py-0.5 text-left font-semibold uppercase tracking-wide text-slate-500 underline decoration-slate-300 decoration-dotted underline-offset-4 transition-colors duration-200 ease-out hover:text-slate-950 focus-visible:text-slate-950 motion-reduce:transition-none dark:text-gray-400 dark:decoration-gray-600 dark:hover:text-white dark:focus-visible:text-white"
      >
        {label}
      </button>
    </Tooltip>
  );
}

interface MetricTooltipProps {
  label: string;
  tip: string;
  side?: "top" | "bottom";
  align?: "center" | "start" | "end";
  className?: string;
}

export function MetricTooltip({
  label,
  tip,
  side = "top",
  align = "start",
  className = "",
}: MetricTooltipProps) {
  return (
    <Tooltip content={tip} side={side} align={align}>
      <span
        tabIndex={0}
        className={`cursor-help rounded-xs underline decoration-slate-300 decoration-dotted underline-offset-4 transition-colors duration-200 ease-out hover:text-[#0F172A] focus-visible:text-[#0F172A] motion-reduce:transition-none dark:decoration-gray-600 dark:hover:text-[#F3F4F6] dark:focus-visible:text-[#F3F4F6] ${className}`}
      >
        {label}
      </span>
    </Tooltip>
  );
}
