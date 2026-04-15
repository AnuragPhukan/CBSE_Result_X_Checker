import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const command = process.argv[2];
if (!["start", "stop", "status"].includes(command)) {
  console.error("Usage: node scripts/service-control.mjs <start|stop|status>");
  process.exit(1);
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));

if (process.platform === "win32") {
  run("powershell.exe", [
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    path.join(scriptDir, "windows", `${command}-monitor.ps1`)
  ]);
} else {
  run("/bin/zsh", [path.join(scriptDir, `${command}-monitor.sh`)]);
}

function run(commandName, args) {
  const result = spawnSync(commandName, args, { stdio: "inherit" });
  if (result.error) {
    throw result.error;
  }
  process.exit(result.status ?? 0);
}
