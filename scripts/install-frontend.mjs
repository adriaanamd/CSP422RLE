import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const frontendDirectory = fileURLToPath(new URL("../blogsite-frontend/", import.meta.url));
const modulesDirectory = join(frontendDirectory, "node_modules");
const frontendIsInstalled =
  existsSync(join(modulesDirectory, "react")) || existsSync(join(modulesDirectory, ".pnpm"));

if (frontendIsInstalled) {
  console.log("Frontend dependencies are already installed.");
  process.exit(0);
}

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const result = spawnSync(npmCommand, ["install", "--no-package-lock"], {
  cwd: frontendDirectory,
  stdio: "inherit",
});

process.exit(result.status ?? 1);
