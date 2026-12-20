// Runs the Android Gradle wrapper on every OS (SVTOB-107, SVTOB-108). The full path is used
// because Windows may be set not to look for programs in the current folder.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const cwd = fileURLToPath(new URL("../android/", import.meta.url));
const windows = process.platform === "win32";
const args = process.argv.slice(2);
const result = windows
  ? spawnSync(`"${join(cwd, "gradlew.bat")}" ${args.join(" ")}`, {
      cwd,
      stdio: "inherit",
      shell: true,
    })
  : spawnSync("sh", [join(cwd, "gradlew"), ...args], { cwd, stdio: "inherit" });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
