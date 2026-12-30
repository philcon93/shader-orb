#!/usr/bin/env node
/**
 * Capture the split orb at desktop and phone sizes.
 * Reuses a server on the configured base URL, otherwise starts the app.
 * Uses the viewport screenshot (not fullPage) because a live WebGL canvas
 * can fail Playwright's full-page capture after a resize.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = join(ROOT, "scripts/screenshots.config.json");
const requireFromRoot = createRequire(join(ROOT, "package.json"));

function loadConfig() {
  return JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function isReachable(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2000), redirect: "manual" });
    return response.status > 0;
  } catch {
    return false;
  }
}

async function waitForServer(url, deadline) {
  while (Date.now() < deadline) {
    if (await isReachable(url)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Server at ${url} did not become ready`);
}

function startApp(startCommand) {
  if (!startCommand || startCommand.length === 0) {
    throw new Error("Server is not reachable and screenshots config has no startCommand.");
  }
  const command = startCommand[0];
  if (!command) {
    throw new Error("startCommand must start with an executable name");
  }
  const child = spawn(command, startCommand.slice(1), {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  child.stdout?.on("data", () => {});
  child.stderr?.on("data", () => {});
  return child;
}

function stopApp(child) {
  if (!child?.pid) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    try {
      child.kill("SIGTERM");
    } catch {
      // already exited
    }
  }
}

async function waitForOrb(page) {
  await page.waitForSelector("canvas", { timeout: 20000 });
  await page.waitForFunction(
    () => {
      const canvases = [...document.querySelectorAll("canvas")];
      return canvases.length >= 2 && canvases.every((canvas) => canvas.width > 0 && canvas.height > 0);
    },
    { timeout: 20000 },
  );
}

async function capture(config) {
  const { chromium } = requireFromRoot("playwright");
  const outDir = join(ROOT, config.outDir ?? "screenshots");
  mkdirSync(outDir, { recursive: true });

  // Optional: point at a local Chromium when Google Chrome isn't installed.
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
  const browser = await chromium.launch(
    executablePath ? { executablePath, headless: true } : { channel: "chrome", headless: true },
  );
  try {
    const page = await browser.newPage();
    await page.goto(config.baseUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
    await waitForOrb(page);

    for (const viewport of config.viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await waitForOrb(page);
      const file = join(outDir, `home-${viewport.width}x${viewport.height}.png`);
      await page.screenshot({ path: file, fullPage: false });
      process.stdout.write(`wrote ${file}\n`);
    }
  } finally {
    await browser.close();
  }
}

async function main() {
  const config = loadConfig();
  if (!config.baseUrl || !Array.isArray(config.viewports)) {
    throw new Error("screenshots config must include baseUrl and viewports");
  }
  const timeoutMs = Number(config.timeoutMs) || 120000;
  const deadline = Date.now() + timeoutMs;
  let started = null;

  const hardExit = setTimeout(() => {
    process.stderr.write(`screenshots timed out after ${timeoutMs}ms\n`);
    stopApp(started);
    process.exit(1);
  }, timeoutMs);

  try {
    await withTimeout(
      (async () => {
        if (!(await isReachable(config.baseUrl))) {
          started = startApp(config.startCommand);
          await waitForServer(config.baseUrl, deadline);
        }
        await capture(config);
      })(),
      timeoutMs,
      "screenshots",
    );
  } finally {
    clearTimeout(hardExit);
    stopApp(started);
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : error}\n`);
  process.exit(1);
});
