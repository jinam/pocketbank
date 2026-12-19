import { readFile, mkdir, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { hash } from "./bank.js";

// Keep the initial password on the operator's machine. Only a salted
// verifier is supplied to the production functions for the first deployment.
const { siteId } = JSON.parse(await readFile(".netlify/state.json", "utf8"));
if (!/^[a-f0-9-]{36}$/i.test(siteId))
  throw Error("Projekt Netlify není připojený.");
const directory = join(homedir(), ".pocketbank");
const file = join(directory, "rodic-" + siteId + ".txt");
await mkdir(directory, { recursive: true, mode: 0o700 });
try {
  await writeFile(file, randomBytes(24).toString("base64url") + "\n", {
    flag: "wx",
    mode: 0o600,
  });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}
const verifier = await hash((await readFile(file, "utf8")).trim());
const command = spawnSync(
  "netlify",
  [
    "deploy",
    "--prod",
    "--site",
    siteId,
    "--secret-env",
    "POCKETBANK_PARENT_HASH=" + verifier,
  ],
  { stdio: "inherit" },
);
if (command.error) throw command.error;
if (command.status !== 0) process.exit(command.status || 1);
console.log("První heslo pro účet rodic najdete v souboru " + file);
