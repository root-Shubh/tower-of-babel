import { useEffect, useRef, useState } from "react";
import { openPdf } from "./pdf";

type Pdf = Awaited<ReturnType<typeof openPdf>>;

/** Draws one PDF page to fit the screen's width, with larger sizes for small print. */
export function PdfPage({ file, page }: { file: Uint8Array; page: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<Pdf>();
  const [zoom, setZoom] = useState(1);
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
      const width = target.parentElement?.clientWidth || 360;
      const scale = (width / source.getViewport({ scale: 1 }).width) * zoom;
      const density = Math.min(window.devicePixelRatio || 1, 2.5);
      const viewport = source.getViewport({ scale: scale * density });
      target.width = viewport.width;
      target.height = viewport.height;
      target.style.width = `${viewport.width / density}px`;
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
    <div className="pdf">
      <div className="pdf__zoom" role="group" aria-label="Page size">
        {[1, 1.5, 2.25].map((size) => (
          <button
            key={size}
            type="button"
            className="search__facet"
            aria-pressed={zoom === size}
            onClick={() => setZoom(size)}
          >
            {size === 1 ? "Fit" : `${size}×`}
          </button>
        ))}
      </div>
      <div className="pdf__sheet">
        <canvas ref={canvas} aria-label={`Page ${page}`} />
      </div>
    </div>
  );
}
