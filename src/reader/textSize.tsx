import { useState } from "react";

/** How large the words of a book are drawn (SVTOB-94). Remembered on the device. */
const KEY = "tob.textSize.v1";
export const SIZES = 4;
const NORMAL = 1;

export function loadTextSize(): number {
  try {
    const stored = localStorage.getItem(KEY);
    const size = Number(stored ?? NORMAL);
    return Number.isInteger(size) && size >= 0 && size < SIZES ? size : NORMAL;
  } catch {
    return NORMAL;
  }
}

export function useTextSize() {
  const [size, setSize] = useState(loadTextSize);
  const change = (next: number) => {
    const clamped = Math.max(0, Math.min(SIZES - 1, next));
    setSize(clamped);
    try {
      localStorage.setItem(KEY, String(clamped));
    } catch {
      // Not remembered this time; the page still changes.
    }
  };
  return { size, change, className: `reading--size${size}` };
}

export function TextSize({ size, change }: { size: number; change: (size: number) => void }) {
  return (
    <div className="text-size" role="group" aria-label="Text size">
      <button
        type="button"
        className="text-size__button"
        aria-label="Smaller text"
        disabled={size === 0}
        onClick={() => change(size - 1)}
      >
        A−
      </button>
      <button
        type="button"
        className="text-size__button text-size__button--large"
        aria-label="Larger text"
        disabled={size === SIZES - 1}
        onClick={() => change(size + 1)}
      >
        A+
      </button>
    </div>
  );
}
