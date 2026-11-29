import { CapacitorHttp, type HttpOptions, type HttpResponse } from "@capacitor/core";
import { CHUNK, deviceNet } from "./net";

vi.mock("@capacitor/core", () => ({ CapacitorHttp: { get: vi.fn() } }));
const get = vi.mocked(CapacitorHttp.get);

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

/** A server that answers requests for pieces of one file. */
function serve(file: Uint8Array, ignoreRange = false) {
  get.mockImplementation(async (options: HttpOptions): Promise<HttpResponse> => {
    const [from, to] = options.headers!.Range!.slice(6).split("-").map(Number);
    if (ignoreRange) return { status: 200, headers: {}, url: options.url, data: base64(file) };
    const part = file.slice(from, to! + 1);
    return {
      status: 206,
      headers: { "content-range": `bytes ${from}-${from! + part.length - 1}/${file.length}` },
      url: "https://mirror.test/file",
      data: base64(part),
    };
  });
}

// Regression for SVTOB-99: a 40 MB book fetched in one piece ran the phone out of memory.
describe("downloading a file", () => {
  const file = Uint8Array.from({ length: CHUNK * 2 + 5 }, (_, i) => i % 251);

  // Braces matter: a function returned from beforeEach is run again as clean-up.
  beforeEach(() => {
    get.mockReset();
  });

  it("asks for it in small pieces and joins them", async () => {
    serve(file);
    const seen: number[] = [];
    const got = await deviceNet.bytes("https://a.test/file", (received) => seen.push(received));
    expect(Buffer.from(got).equals(Buffer.from(file))).toBe(true);
    expect(seen).toEqual([CHUNK, CHUNK * 2, file.length]);
    expect(get.mock.calls.map(([o]) => o.url)).toEqual([
      "https://a.test/file",
      "https://mirror.test/file",
      "https://mirror.test/file",
    ]);
  });

  it("takes a whole file from a server that does not serve pieces", async () => {
    serve(file.slice(0, 10), true);
    expect(await deviceNet.bytes("https://a.test/file")).toHaveLength(10);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("refuses a redirect that drops encryption or leaves the Archive", async () => {
    for (const [asked, arrived] of [
      ["https://a.test/f", "http://a.test/f"],
      ["https://archive.org/download/x/f", "https://elsewhere.test/f"],
    ] as const) {
      get.mockResolvedValue({ status: 200, headers: {}, url: arrived, data: "" });
      await expect(deviceNet.bytes(asked)).rejects.toThrow(/redirected/);
    }
  });

  it("tries a failed piece again, then gives up with a reason", async () => {
    get.mockRejectedValue(new Error("reset"));
    await expect(deviceNet.bytes("https://a.test/file")).rejects.toThrow(/could not be reached/);
    expect(get).toHaveBeenCalledTimes(3);
  });
});
