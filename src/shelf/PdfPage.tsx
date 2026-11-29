import { useEffect, useRef, useState } from "react";
import { openPdf } from "./pdf";

type Pdf = Awaited<ReturnType<typeof openPdf>>;

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

interface Props {
  file: Uint8Array;
  page: number;
  /** 1 fits the screen's width. */
  zoom: number;
  onZoom: (zoom: number) => void;
}

const spread = (touches: React.TouchList) =>
  Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);

/** Draws one PDF page. Two fingers enlarge it (SVTOB-102). */
export function PdfPage({ file, page, zoom, onZoom }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const pinch = useRef<{ start: number; scale: number } | null>(null);
  const [pdf, setPdf] = useState<Pdf>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    const opening = openPdf(file);
    opening.then(
      (opened) => current && setPdf(opened),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
      void opening.then((opened) => opened.close()).catch(() => {});
    };
  }, [file]);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let drawing: { cancel: () => void; promise: Promise<void> } | undefined;
    void (async () => {
      const source = await pdf.document.getPage(page);
      const target = canvas.current;
      if (cancelled || !target) return;
      const width = sheet.current?.clientWidth || 360;
      const scale = (width / source.getViewport({ scale: 1 }).width) * zoom;
      const density = Math.min(window.devicePixelRatio || 1, 2.5);
      const viewport = source.getViewport({ scale: scale * density });
      target.width = viewport.width;
      target.height = viewport.height;
      target.style.width = `${viewport.width / density}px`;
      target.style.transform = "";
      const context = target.getContext("2d");
      if (!context) throw new Error("no canvas");
      drawing = source.render({ canvasContext: context, viewport });
      await drawing.promise;
    })().catch((error: unknown) => {
      const stopped = error instanceof Error && error.name === "RenderingCancelledException";
      if (!cancelled && !stopped) setFailed(true);
    });
    return () => {
      cancelled = true;
      drawing?.cancel();
    };
  }, [pdf, page, zoom]);

  if (failed) return <p className="floor__note">This page could not be shown.</p>;
  return (
    <div
      className="pdf pdf__sheet"
      ref={sheet}
      data-zoomed={zoom > 1}
      onTouchStart={(event) => {
        if (event.touches.length === 2) {
          pinch.current = { start: spread(event.touches), scale: 1 };
        }
      }}
      onTouchMove={(event) => {
        const held = pinch.current;
        if (!held || event.touches.length !== 2 || !canvas.current) return;
        held.scale = clampZoom((spread(event.touches) / held.start) * zoom) / zoom;
        // A quick stretch while the fingers move; the page is redrawn sharply after.
        canvas.current.style.transformOrigin = "top left";
        canvas.current.style.transform = `scale(${held.scale})`;
      }}
      onTouchEnd={() => {
        const held = pinch.current;
        if (!held) return;
        pinch.current = null;
        if (Math.abs(held.scale - 1) > 0.02) onZoom(clampZoom(zoom * held.scale));
      }}
    >
      <canvas ref={canvas} aria-label={`Page ${page}`} />
    </div>
  );
}
