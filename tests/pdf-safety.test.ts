// @vitest-environment node
import { reportOf } from "../src/online/safety";

/** Runs the real PDF engine over small PDFs, so the safety check is tested against it. */
function pdfWith(catalog: string, extra: string[] = []): Uint8Array {
  const objects = [
    `<</Type/Catalog/Pages 2 0 R${catalog}>>`,
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>",
    ...extra,
  ];
  let pdf = "%PDF-1.7\n";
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

async function inspect(data: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  try {
    return await reportOf(await task.promise);
  } finally {
    await task.destroy();
  }
}

describe("inspecting a PDF", { timeout: 30_000 }, () => {
  it("passes a plain document", async () => {
    expect(await inspect(pdfWith(""))).toEqual({ scripts: false, attachments: false });
  });

  it("finds a script that runs on opening", async () => {
    const data = pdfWith("/OpenAction<</S/JavaScript/JS(app.alert\\(1\\))>>");
    expect((await inspect(data)).scripts).toBe(true);
  });

  it("finds a named document script", async () => {
    const data = pdfWith("/Names<</JavaScript<</Names[(a) <</S/JavaScript/JS(var x)>>]>>>>");
    expect((await inspect(data)).scripts).toBe(true);
  });

  it("finds an attached file", async () => {
    const data = pdfWith("/Names<</EmbeddedFiles<</Names[(a.exe) 4 0 R]>>>>", [
      "<</Type/Filespec/F(a.exe)/EF<</F 5 0 R>>>>",
      "<</Type/EmbeddedFile/Length 2>>\nstream\nMZ\nendstream",
    ]);
    expect((await inspect(data)).attachments).toBe(true);
  });
});
