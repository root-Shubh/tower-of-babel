import type { CapacitorConfig } from "@capacitor/cli";

// Offline app: no server.url, no remote content. Everything ships inside the bundle.
const config: CapacitorConfig = {
  appId: "com.rootshubh.towerofbabel",
  appName: "Tower of Babel",
  webDir: "dist",
  // Logging would copy every search and downloaded book into the device's log.
  loggingBehavior: "none",
  android: {
    allowMixedContent: false,
  },
};

export default config;
