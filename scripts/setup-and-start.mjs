import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));

if (process.platform === "win32") {
  run("powershell.exe", [
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    path.join(scriptDir, "windows", "install-and-start.ps1")
  ]);
} else {
  run("/bin/zsh", [path.join(scriptDir, "install-and-start.sh")]);
}

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) {
    throw result.error;
  }
  process.exit(result.status ?? 0);
}
