"use strict";

// A judge or a guest can have a slow or busy PC. A fresh browser with a processor four times slower plays one whole
// ranked run, and one picture of it takes 0.6 seconds on purpose. The run must reach the board.
// Then one picture takes 1.5 seconds. That is a real break, so the run pauses.
// node tests/slow-pc.cjs [booth folder] [how many times slower]
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const stage = path.resolve(process.argv[2] || path.join(__dirname, "..", "dist", "gullpost-0.5.0"));
const rate = Number(process.argv[3] || 4);
const origin = "http://127.0.0.1:8765";
const stopNames = ["Breakwater", "Old Lantern", "Sunward Shoal", "East Lock", "Salt Wharf", "Tern Channel", "Signal Point", "Outer Light"];

async function until(page, what, ready, seconds) {
	const end = Date.now() + seconds * 1000;
	for (;;) {
		const state = await page.evaluate(() => Gullpost.state());
		if (ready(state)) return state;
		if (state.phase === "paused" || Date.now() > end) throw Error(`Waited for ${what}. The game says: ${state.phase}, ${state.label}`);
		await delay(60);
	}
}

// The page stays busy for this long, so the next picture is late.
function hold(page, milliseconds) {
	return page.evaluate((length) => {
		const end = performance.now() + length;
		while (performance.now() < end);
	}, milliseconds);
}

async function start(page) {
	await page.locator("#canvas").focus();
	await page.keyboard.press("Space");
	await until(page, "the first ferry", (state) => state.phase === "play", 12);
}

async function main() {
	if (os.freemem() < 8 * 1024 * 1024 * 1024) throw Error("Slow PC test stopped: less than 8 GB of free memory.");
	const server = spawn("python", [path.join(stage, "serve.py")], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
	let browser;
	const errors = [];
	try {
		await new Promise((resolve, reject) => {
			server.once("exit", (code) => reject(Error("The booth server stopped with code " + code)));
			server.once("error", reject);
			server.stdout.once("data", resolve);
		});
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", headless: true,
			args: ["--enable-unsafe-swiftshader", "--mute-audio"] });
		const context = await browser.newContext({ viewport: { width: 1280, height: 775 }, serviceWorkers: "block" });
		const page = await context.newPage();
		page.on("pageerror", (error) => errors.push(error.message));
		await page.addInitScript(() => {
			window.slowPictures = [];
			let last = performance.now();
			requestAnimationFrame(function look() {
				const now = performance.now();
				if (now - last > 100) window.slowPictures.push([Math.round(now - last), window.Gullpost?.state().phase]);
				last = now;
				requestAnimationFrame(look);
			});
		});
		const session = await context.newCDPSession(page);
		await session.send("Emulation.setCPUThrottlingRate", { rate });
		const opened = Date.now();
		await page.goto(origin + "/");
		await page.waitForFunction(() => window.Gullpost?.state().phase === "attract", null, { timeout: 90000, polling: 250 });
		console.log(`The title is ready after ${((Date.now() - opened) / 1000).toFixed(1)} s with a processor ${rate} times slower.`);
		await delay(1500);
		await page.evaluate(() => { window.slowPictures.length = 0; });

		await start(page);
		for (const [stop, name] of stopNames.entries()) {
			await until(page, name, (state) => state.label.startsWith(name) && state.label.endsWith("Tap to drop"), 12);
			await delay(900);
			if (stop === 2) await hold(page, 600);
			await page.keyboard.press("Space");
			await until(page, "the landing at " + name, (state) => /sealed|catch|Overboard/.test(state.label), 12);
		}
		const end = await until(page, "the daily rank", (state) => state.phase === "results" && /Daily rank/.test(state.label), 15);
		const pictures = await page.evaluate(() => window.slowPictures.filter(([, phase]) => phase === "cue" || phase === "play").map(([time]) => time));
		assert.ok(pictures.some((time) => time >= 600), "the busy moment did not hold a picture");
		console.log(`The ranked run reached the board: ${end.label}`);
		console.log(`Pictures of the run over 100 ms: ${pictures.sort((a, b) => b - a).join(", ")} ms. One of them was held for 600 ms on purpose.`);

		await until(page, "the title", (state) => state.phase === "attract", 20);
		await start(page);
		await hold(page, 1500);
		await delay(400);
		const paused = await page.evaluate(() => Gullpost.state());
		assert.equal(paused.phase, "paused", "a break of 1.5 seconds must pause the run");
		assert.match(paused.label, /long frame interrupted/);
		assert.deepEqual(errors, []);
		console.log("A break of 1.5 seconds pauses the run.");
	} finally {
		await browser?.close();
		server.kill();
	}
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
