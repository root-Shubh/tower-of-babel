import { useRef, useState } from "react";
import { createPortal } from "react-dom";

export const ZOOMS = [1, 1.5, 2, 3, 4];

const spread = (touches: React.TouchList) =>
  Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);

/**
 * Shows a picture or drawing full screen, to enlarge with the buttons or two fingers and
 * drag about (SVTOB-104). The picture inside is told nothing: its width is scaled.
 */
export function Zoomable({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const pinch = useRef<{ start: number; from: number } | null>(null);
  const clamp = (value: number) => Math.min(4, Math.max(1, value));
  const step = (way: 1 | -1) => {
    const next =
      way === 1 ? ZOOMS.find((z) => z > zoom) : [...ZOOMS].reverse().find((z) => z < zoom);
    if (next) setZoom(next);
  };
  return (
    <>
      <div className="zoomable">
        {children}
        <button
          type="button"
          className="zoomable__open"
          aria-label={`Enlarge ${label}`}
          onClick={() => {
            setZoom(1);
            setOpen(true);
          }}
        >
          ⤢ Enlarge
        </button>
      </div>
      {open
        ? createPortal(
            <div className="zoom" role="dialog" aria-modal="true" aria-label={label}>
              <div className="zoom__bar">
                <button
                  type="button"
                  className="zoom__button"
                  aria-label="Zoom out"
                  disabled={zoom <= 1}
                  onClick={() => step(-1)}
                >
                  −
                </button>
                <span className="zoom__level">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  className="zoom__button"
                  aria-label="Zoom in"
                  disabled={zoom >= 4}
                  onClick={() => step(1)}
                >
                  +
                </button>
                <button type="button" className="zoom__button" onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
              <div
                className="zoom__view"
                onTouchStart={(event) => {
                  if (event.touches.length === 2) {
                    pinch.current = { start: spread(event.touches), from: zoom };
                  }
                }}
                onTouchMove={(event) => {
                  const held = pinch.current;
                  if (!held || event.touches.length !== 2) return;
                  setZoom(clamp((spread(event.touches) / held.start) * held.from));
                }}
                onTouchEnd={() => (pinch.current = null)}
              >
                <div className="zoom__content" style={{ width: `${zoom * 100}%` }}>
                  {children}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
