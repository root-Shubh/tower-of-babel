import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { platform } from "./index";

vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: vi.fn(), isNativePlatform: vi.fn() },
}));
vi.mock("@capacitor/app", () => ({
  App: { addListener: vi.fn(), exitApp: vi.fn() },
}));

const getPlatform = vi.mocked(Capacitor.getPlatform);
const isNative = vi.mocked(Capacitor.isNativePlatform);
const addListener = vi.mocked(NativeApp.addListener);
const exitApp = vi.mocked(NativeApp.exitApp);

/** Pretends to be one of the shells the app runs in. */
function runOn(name: "android" | "ios" | "web") {
  getPlatform.mockReturnValue(name);
  isNative.mockReturnValue(name !== "web");
}

// Braces matter: a function returned from beforeEach is run again as clean-up.
beforeEach(() => {
  vi.resetAllMocks();
});

describe("platform name", () => {
  it.each(["android", "ios", "web"] as const)("reports %s", (name) => {
    runOn(name);
    expect(platform.name()).toBe(name);
    expect(platform.isNative()).toBe(name !== "web");
  });

  it("treats an unknown shell as the web", () => {
    getPlatform.mockReturnValue("electron");
    expect(platform.name()).toBe("web");
  });
});

describe("back gesture", () => {
  it("does not listen on the web", () => {
    runOn("web");
    const stop = platform.onBack(() => {});
    expect(addListener).not.toHaveBeenCalled();
    expect(() => stop()).not.toThrow();
  });

  it.each(["android", "ios"] as const)("listens and stops cleanly on %s", async (name) => {
    runOn(name);
    const remove = vi.fn().mockResolvedValue(undefined);
    addListener.mockReturnValue(Promise.resolve({ remove }) as never);
    const handler = vi.fn();

    const stop = platform.onBack(handler);
    expect(addListener).toHaveBeenCalledWith("backButton", expect.any(Function));

    const fire = addListener.mock.calls[0]![1] as () => void;
    fire();
    expect(handler).toHaveBeenCalledTimes(1);

    stop();
    stop();
    await Promise.resolve();
    await Promise.resolve();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe("exit", () => {
  it("closes the app on Android", async () => {
    runOn("android");
    exitApp.mockResolvedValue(undefined);
    await expect(platform.exit()).resolves.toBe(true);
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  it("reports false when Android refuses", async () => {
    runOn("android");
    exitApp.mockRejectedValue(new Error("unavailable"));
    await expect(platform.exit()).resolves.toBe(false);
  });

  it.each(["ios", "web"] as const)("does nothing on %s", async (name) => {
    runOn(name);
    await expect(platform.exit()).resolves.toBe(false);
    expect(exitApp).not.toHaveBeenCalled();
  });
});
