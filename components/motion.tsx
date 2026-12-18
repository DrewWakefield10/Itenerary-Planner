"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from "react";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * One delegated listener keeps pointer motion out of every card component.
 * Magnetic elements lean toward the cursor; postcards take a small tilt from
 * pointer velocity and leave the layout untouched when the pointer exits.
 */
export function MotionDirector() {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (
      reduced ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const last = new WeakMap<HTMLElement, { x: number; y: number }>();
    let frame = 0;
    let pending: { el: HTMLElement; x: number; y: number } | null = null;

    const resetMagnetic = (el: HTMLElement) => {
      el.style.transform = "";
    };
    const resetTilt = (el: HTMLElement) => {
      el.style.removeProperty("--tilt-x");
      el.style.removeProperty("--tilt-y");
      last.delete(el);
    };
    const applyTilt = () => {
      frame = 0;
      if (!pending) return;
      const { el, x, y } = pending;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const previous = last.get(el);
      const dx = previous ? x - previous.x : 0;
      const dy = previous ? y - previous.y : 0;
      last.set(el, { x, y });
      const nx = (x - rect.left) / rect.width - 0.5;
      const ny = (y - rect.top) / rect.height - 0.5;
      el.style.setProperty(
        "--tilt-y",
        `${clamp(dx * 0.8 + nx * 5, -9, 9).toFixed(2)}deg`,
      );
      el.style.setProperty(
        "--tilt-x",
        `${clamp(-dy * 0.8 - ny * 5, -9, 9).toFixed(2)}deg`,
      );
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      if (!(event.target instanceof Element)) return;
      const magnetic = event.target.closest<HTMLElement>("[data-magnetic]");
      if (magnetic) {
        const rect = magnetic.getBoundingClientRect();
        const x = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        const y = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        magnetic.style.transform = `translate(${clamp(x, -1, 1) * 4}px, calc(-2px + ${clamp(y, -1, 1) * 3}px))`;
      }
      const tilt = event.target.closest<HTMLElement>(".postcard");
      if (tilt) {
        pending = { el: tilt, x: event.clientX, y: event.clientY };
        if (!frame) frame = requestAnimationFrame(applyTilt);
      }
    };
    const out = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      const magnetic = event.target.closest<HTMLElement>("[data-magnetic]");
      if (magnetic) {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !magnetic.contains(next))
          resetMagnetic(magnetic);
      }
      const tilt = event.target.closest<HTMLElement>(".postcard");
      if (tilt) {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !tilt.contains(next)) resetTilt(tilt);
      }
    };
    const down = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      const magnetic = event.target.closest<HTMLElement>("[data-magnetic]");
      if (magnetic) resetMagnetic(magnetic);
    };
    const resetAll = () => {
      document
        .querySelectorAll<HTMLElement>("[data-magnetic]")
        .forEach(resetMagnetic);
      document.querySelectorAll<HTMLElement>(".postcard").forEach(resetTilt);
      pending = null;
      cancelAnimationFrame(frame);
      frame = 0;
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerout", out, { passive: true });
    document.addEventListener("pointerdown", down, { passive: true });
    document.addEventListener("pointercancel", resetAll, { passive: true });
    window.addEventListener("blur", resetAll);
    window.addEventListener("scroll", resetAll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", out);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointercancel", resetAll);
      window.removeEventListener("blur", resetAll);
      window.removeEventListener("scroll", resetAll);
    };
  }, [reduced]);
  return null;
}

/**
 * Measures the selected tab and exposes a transform for the sliding pill.
 * The indicator is decorative; the buttons keep their normal semantics.
 */
export function useTabGlide<T extends HTMLElement>(activeKey: string | number) {
  const [host, setHost] = useState<T | null>(null);
  const ref = useCallback((node: T | null) => setHost(node), []);
  const [style, setStyle] = useState<CSSProperties>({
    opacity: 0,
    width: 0,
  });
  useEffect(() => {
    if (!host) return;
    let frame = 0;
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const active = host.querySelector<HTMLElement>(
        "[data-glide-active='true']",
      );
      if (!active) {
        setStyle({ opacity: 0, width: 0 });
        return;
      }
      const hostRect = host.getBoundingClientRect();
      const rect = active.getBoundingClientRect();
      const border = parseFloat(getComputedStyle(host).borderLeftWidth) || 0;
      setStyle({
        opacity: 1,
        width: rect.width,
        transform: `translateX(${rect.left - hostRect.left - border}px)`,
      });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(host);
    host.querySelectorAll("button").forEach((button) => observer.observe(button));
    window.addEventListener("resize", schedule);
    document.fonts?.ready.then(schedule).catch(() => undefined);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [host, activeKey]);
  return { ref, style };
}

type HoldButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onClick"
> & {
  onConfirm: () => void;
  holdMs?: number;
};

/**
 * A destructive control that only fires after a deliberate press-and-hold.
 * Pointer, touch and keyboard all use the same timer; releasing early cancels.
 */
export function HoldButton({
  onConfirm,
  holdMs = 800,
  className = "",
  children,
  disabled,
  title,
  style,
  ...props
}: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const holdingRef = useRef(false);
  const fired = useRef(false);
  const keyboardClick = useRef(false);

  const cancel = useCallback(() => {
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    }
    holdingRef.current = false;
    setHolding(false);
  }, []);

  const finish = useCallback(() => {
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    }
    holdingRef.current = false;
    setHolding(false);
    if (fired.current) return;
    fired.current = true;
    onConfirm();
    window.setTimeout(() => {
      fired.current = false;
    }, 0);
  }, [onConfirm]);

  const start = useCallback(() => {
    if (disabled || holdingRef.current) return;
    fired.current = false;
    holdingRef.current = true;
    setHolding(true);
    timer.current = window.setTimeout(finish, holdMs);
  }, [disabled, finish, holdMs]);

  useEffect(() => () => cancel(), [cancel]);
  useEffect(() => {
    if (!holding) return;
    const stop = () => cancel();
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
    };
  }, [holding, cancel]);

  return (
    <button
      {...props}
      type={props.type || "button"}
      disabled={disabled}
      title={title ?? "Press and hold to confirm"}
      style={{ ...style, "--hold-ms": `${holdMs}ms` } as CSSProperties}
      className={`${className} hold-button${holding ? " is-holding" : ""}`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        start();
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (event.repeat) return;
        keyboardClick.current = true;
        start();
      }}
      onKeyUp={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        cancel();
        window.setTimeout(() => {
          keyboardClick.current = false;
        }, 0);
      }}
      onBlur={cancel}
      onClick={(event) => {
        event.preventDefault();
        if (keyboardClick.current) return;
        // Assistive technology can emit a synthetic click with no pointer or
        // keyboard press; keep that path usable without weakening pointer holds.
        if (event.detail === 0 && !fired.current) {
          fired.current = true;
          cancel();
          onConfirm();
          window.setTimeout(() => {
            fired.current = false;
          }, 0);
        }
      }}
    >
      <span className="hold-fill" aria-hidden="true" />
      <span className="hold-label">{children}</span>
    </button>
  );
}

type ProgressButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  busy?: boolean;
  busyLabel?: string;
  children: ReactNode;
};

/** A button that turns its own surface into an indeterminate progress track. */
export function ProgressButton({
  busy = false,
  busyLabel = "Working…",
  className = "",
  children,
  disabled,
  ...props
}: ProgressButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${className} progress-button${busy ? " is-busy" : ""}`}
    >
      <span className="progress-button-fill" aria-hidden="true" />
      <span className="progress-button-label">
        {busy ? busyLabel : children}
      </span>
    </button>
  );
}
