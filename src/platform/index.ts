import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/**
 * The one place the app talks to the device shell (SVTOB-106). Screens ask for what they
 * need here instead of importing Capacitor plugins, so Android, iOS and the plain web build
 * behave the same and a new platform needs changes in this folder only.
 */
export type PlatformName = "android" | "ios" | "web";

export interface Platform {
  name: () => PlatformName;
  /** True when running inside the Android or iOS shell. */
  isNative: () => boolean;
  /**
   * Calls `handler` when the system back gesture or button is used. Returns a function that
   * stops listening. The web build has no such button, so nothing is ever called there.
   */
  onBack: (handler: () => void) => () => void;
  /** Leaves the app where the platform allows it. Resolves to false where it cannot. */
  exit: () => Promise<boolean>;
}

export const platform: Platform = {
  name() {
    const name = Capacitor.getPlatform();
    return name === "android" || name === "ios" ? name : "web";
  },

  isNative() {
    return Capacitor.isNativePlatform();
  },

  onBack(handler) {
    if (!Capacitor.isNativePlatform()) return () => {};
    // iOS has no hardware back button; the plugin simply never fires there.
    const listener = NativeApp.addListener("backButton", () => handler());
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      void listener.then((handle) => handle.remove()).catch(() => {});
    };
  },

  async exit() {
    // Apple's guidelines discourage apps that close themselves, and the web build cannot.
    if (platform.name() !== "android") return false;
    try {
      await NativeApp.exitApp();
      return true;
    } catch {
      return false;
    }
  },
};
