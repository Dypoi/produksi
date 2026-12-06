#!/usr/bin/env node
/** Menunggu proses server lama berhenti & port bebas, lalu menyalakan ulang server setelah git pull. */
import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const getArg = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const oldPid = Number(getArg("--pid", "0"));
const port = Number(getArg("--port", "3000"));
const dev = args.includes("--dev");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function portBusy(p) {
  return new Promise((resolve) => {
    const s = net.connect({ port: p, host: "127.0.0.1" });
    s.once("connect", () => {
      s.destroy();
      resolve(true);
    });
    s.once("error", () => resolve(false));
    setTimeout(() => {
      s.destroy();
      resolve(false);
    }, 800);
  });
}

for (let i = 0; i < 60; i++) {
  if (!pidAlive(oldPid) && !(await portBusy(port))) break;
  await sleep(300);
}

const child = spawn(
  process.execPath,
  [path.join(ROOT, "server", "index.mjs"), ...(dev ? ["--dev"] : [])],
  {
    cwd: ROOT,
    detached: true,
    stdio: "ignore",
    env: { ...process.env, PORT: String(port) },
    windowsHide: true,
  },
);
child.unref();
