"use strict";
// Takes the evidence pictures with the shipped booth.json (no test config). Run: node tests/evidence.cjs <output folder>
// Needs dist/stage (run tools/stage.ps1 first).
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const repo = path.join(__dirname, "..");
const stage = path.join(repo, "dist", "stage");
const origin = "http://127.0.0.1:8765";
const out = path.resolve(process.argv[2] || path.join(repo, "docs", "evidence", "0.5.0"));
const [viewWidth, viewHeight] = (process.argv[3] || "1280x775").split("x").map(Number);
const tag = "-" + viewWidth + "x" + viewHeight;
const stopNames = ["Breakwater", "Old Lantern", "Sunward Shoal", "East Lock", "Salt Wharf", "Tern Channel", "Signal Point", "Outer Light"];
const dropTimes = [2000, 750, 2460, 950, 635, 3100, 2190, 2210];

async function rankedTurn(page) {
	await page.locator("#canvas").focus();
	await page.keyboard.press("Space");
	await page.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
	for (const [stop, name] of stopNames.entries()) {
		try {
			await page.waitForFunction((ferry) => Gullpost.state().label.startsWith(ferry), name, { timeout: 6500 });
		} catch (error) {
			const state = await page.evaluate(() => Gullpost.state());
			throw Error(`Ferry ${name} was not reached: ${JSON.stringify(state)}; ${error.message}`);
		}
		const at = performance.now();
		await delay(Math.max(0, dropTimes[stop] - (performance.now() - at)));
		await page.keyboard.press("Space");
		await page.waitForFunction(() => !Gullpost.state().label.endsWith("Tap to drop"), null, { timeout: 1200 });
		await page.waitForFunction(() => /sealed|catch|Overboard|Too late/.test(Gullpost.state().label), null, { timeout: 1800 });
		if (stop === 1) await page.screenshot({ path: path.join(out, "play" + tag + ".png") });
	}
	await page.waitForFunction(() => Gullpost.state().phase === "results", null, { timeout: 6500 });
	await page.waitForFunction(() => /Daily rank/.test(Gullpost.state().label), null, { timeout: 2000 });
	return page.evaluate(() => Gullpost.state().run);
}


async function main() {
	if (os.freemem() < 8 * 1024 * 1024 * 1024) throw Error("Stopped: less than 8 GB of free memory.");
	await fs.mkdir(out, { recursive: true });
	const server = spawn("python", [path.join(stage, "serve.py")], { cwd: repo, windowsHide: true, stdio: "ignore" });
	let browser;
	try {
		await delay(1500);
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", args: ["--enable-unsafe-swiftshader", "--mute-audio"] });
		const context = await browser.newContext({ viewport: { width: viewWidth, height: viewHeight }, serviceWorkers: "block" });
		await context.route("**/*", (route) => route.request().url().startsWith(origin + "/") ? route.continue() : route.abort("internetdisconnected"));
		const board = await context.newPage();
		await board.goto(origin + "/board.html");
		const game = await context.newPage();
		await game.goto(origin + "/");
		await game.locator("#canvas").waitFor({ state: "visible", timeout: 25000 });
		await game.waitForFunction(() => document.documentElement.dataset.lease === "active", null, { timeout: 8000 });
		await game.waitForTimeout(1200);
		await game.screenshot({ path: path.join(out, "title" + tag + ".png") });
		const run = await rankedTurn(game);
		await game.locator("#initials").waitFor({ state: "visible", timeout: 3000 });
		await game.screenshot({ path: path.join(out, "score-screen" + tag + ".png") });
		await board.bringToFront();
		await board.waitForFunction(() => document.querySelectorAll("tbody tr").length >= 1);
		await board.screenshot({ path: path.join(out, "second-screen" + tag + ".png") });
		const url = await game.evaluate((id) => {
			const row = GullpostBoard.readBoard().then((rows) => rows.find((entry) => entry.id === id));
			return row.then((r) => GullpostLogic.postcardUrl(JSON.parse(Gullpost.config()), location.origin,
				{ day: r.day, alias: r.alias, points: r.points, centered: r.centered, caught: r.caught, distance: r.distance, stamps: r.stamps }));
		}, run);
		const card = await context.newPage();
		await card.goto(url);
		await card.screenshot({ path: path.join(out, "postcard-page" + tag + ".png"), fullPage: true });
		console.log("pictures in " + out);
	} finally {
		await browser?.close();
		server.kill();
	}
}

main().catch((error) => { console.error(error); process.exit(1); });
