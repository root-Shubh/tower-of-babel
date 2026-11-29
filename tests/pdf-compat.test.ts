// @vitest-environment node

/**
 * Regression test for SVTOB-92: PDFs could not be added on older Android WebViews, because
 * the PDF engine needed `Promise.withResolvers` (Chrome 119). The engine must work without it.
 */
function tinyPdf(): Uint8Array {
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    "<</Length 35>>\nstream\nBT /F1 12 Tf 20 100 Td (Wells) Tj ET\nendstream",
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  pdf += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

describe("PDF engine on an older WebView", () => {
  // Loading the engine the first time took 13 s on a Windows CI runner.
  it("reads a PDF without Promise.withResolvers", { timeout: 30_000 }, async () => {
    const holder = Promise as unknown as { withResolvers?: unknown };
    const original = holder.withResolvers;
    delete holder.withResolvers;
    try {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const task = pdfjs.getDocument({ data: tinyPdf() });
      const document = await task.promise;
      const text = await (await document.getPage(1)).getTextContent();
      expect(text.items.map((i) => ("str" in i ? i.str : "")).join("")).toContain("Wells");
      await task.destroy();
    } finally {
      holder.withResolvers = original;
    }
  });
});
