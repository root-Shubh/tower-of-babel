import { checkFile } from "./safety";
import type { Download } from "./types";

const bytes = (text: string) => new TextEncoder().encode(text);
const pdf: Download = { format: "pdf", url: "https://a.test/a.pdf" };
const epub: Download = { format: "epub", url: "https://a.test/a.epub" };
const clean = async () => ({ scripts: false, attachments: false });

describe("checking a fetched file", () => {
  it("accepts a plain PDF and says what was checked", async () => {
    expect(await checkFile(bytes("%PDF-1.7 ..."), pdf, clean)).toEqual([
      "Secure connection",
      "A real PDF with no scripts or attached files",
    ]);
  });

  it("matches the library's fingerprint, and refuses a file that differs", async () => {
    // SHA-1 of the five bytes "%PDF-".
    const data = bytes("%PDF-");
    const digest = await crypto.subtle.digest("SHA-1", data.slice());
    const sha1 = Buffer.from(digest).toString("hex");
    expect(await checkFile(data, { ...pdf, sha1 }, clean)).toContain(
      "Matches the library's fingerprint",
    );
    await expect(checkFile(bytes("%PDF-x"), { ...pdf, sha1 }, clean)).rejects.toThrow(
      /fingerprint/,
    );
  });

  it("refuses files that only pretend to be books", async () => {
    await expect(checkFile(bytes("<html>sign in</html>"), pdf, clean)).rejects.toThrow(
      /not really a PDF/,
    );
    await expect(checkFile(bytes("MZ program"), epub, clean)).rejects.toThrow(/not really an EPUB/);
    expect(await checkFile(bytes("PK\u0003\u0004rest"), epub, clean)).toHaveLength(2);
  });

  it("refuses a PDF with scripts, attachments, or that cannot be inspected", async () => {
    const data = bytes("%PDF-1.7");
    const with_ = (scripts: boolean, attachments: boolean) => async () => ({
      scripts,
      attachments,
    });
    await expect(checkFile(data, pdf, with_(true, false))).rejects.toThrow(/script/);
    await expect(checkFile(data, pdf, with_(false, true))).rejects.toThrow(/attached/);
    await expect(checkFile(data, pdf, () => Promise.reject(new Error("bad")))).rejects.toThrow(
      /could not be inspected/,
    );
  });
});
