import { OnlineError } from "./net";
import type { Download } from "./types";

/**
 * What is checked before a fetched file may join the bookshelf (SVTOB-100). A file that
 * fails is thrown away. These checks find damaged, disguised and active files; they cannot
 * judge whether a book's contents are true or safe to follow.
 */
export interface PdfReport {
  scripts: boolean;
  attachments: boolean;
}

export type PdfInspector = (data: Uint8Array) => Promise<PdfReport>;

/** The part of the PDF engine the check needs. */
interface Inspectable {
  getJSActions: () => Promise<object | null>;
  getAttachments: () => Promise<unknown>;
}

export async function reportOf(document: Inspectable): Promise<PdfReport> {
  const [actions, attachments] = await Promise.all([
    document.getJSActions(),
    document.getAttachments(),
  ]);
  const found = (value: unknown) => !!value && Object.keys(value as object).length > 0;
  return { scripts: found(actions), attachments: found(attachments) };
}

/** Looks inside a PDF with the app's own PDF engine, without running anything in it. */
export const inspectPdf: PdfInspector = async (data) => {
  const { openPdf } = await import("../shelf/pdf");
  const pdf = await openPdf(data);
  try {
    return await reportOf(pdf.document);
  } finally {
    await pdf.close();
  }
};

const startsWith = (data: Uint8Array, text: string, within = 1) => {
  const head = String.fromCharCode(...data.subarray(0, within - 1 + text.length));
  return head.includes(text);
};

async function sha1(data: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new OnlineError("This device cannot check the file's fingerprint, so it was not added.");
  }
  const digest = await crypto.subtle.digest("SHA-1", data.slice());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Returns the checks the file passed, in words; throws the reason when it fails one. */
export async function checkFile(
  data: Uint8Array,
  file: Download,
  inspect: PdfInspector = inspectPdf,
): Promise<string[]> {
  const passed = ["Secure connection"];
  if (file.sha1) {
    if ((await sha1(data)) !== file.sha1.toLowerCase()) {
      throw new OnlineError(
        "The file does not match the library's fingerprint, so it was thrown away.",
      );
    }
    passed.push("Matches the library's fingerprint");
  }
  if (file.format === "epub") {
    if (!startsWith(data, "PK\u0003\u0004")) {
      throw new OnlineError("This is not really an EPUB book, so it was thrown away.");
    }
    // The reader keeps only the words and pictures of an EPUB.
    passed.push("A real EPUB; only its text and pictures are used");
  } else {
    if (!startsWith(data, "%PDF-", 1024)) {
      throw new OnlineError("This is not really a PDF, so it was thrown away.");
    }
    const report = await inspect(data).catch(() => {
      throw new OnlineError("This PDF could not be inspected, so it was not added.");
    });
    if (report.scripts) {
      throw new OnlineError("This PDF contains a script, so it was thrown away.");
    }
    if (report.attachments) {
      throw new OnlineError("This PDF carries hidden attached files, so it was thrown away.");
    }
    passed.push("A real PDF with no scripts or attached files");
  }
  return passed;
}
