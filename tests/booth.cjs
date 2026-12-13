"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const repo = path.join(__dirname, "..");
const evidence = path.join(repo, "dist", "evidence");
const booth = path.join(repo, "dist", "gullpost-0.1.1");
const root = "http://127.0.0.1:8765";
const turns = Number(process.env.GULLPOST_TURNS || 2);
const quick = process.env.GULLPOST_QUICK === "1";
const picturesOnly = process.env.GULLPOST_PICTURES === "1";

async function main() {
	await fs.mkdir(evidence, { recursive: true });
	const server = spawn("python", [path.join(booth, "serve.py")], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
	let browser;
	const report = { turns: [], pageErrors: [], external: [], consoleErrors: [], resetTimes: [], postCollectionCheckpoints: [] };
	try {
		await new Promise((resolve, reject) => {
			server.once("exit", (code) => reject(Error("Booth server stopped with code " + code)));
			server.once("error", reject);
			server.stdout.once("data", resolve);
			server.stderr.once("data", (data) => reject(Error(String(data))));
		});
		const response = await fetch(root + "/index.wasm", { method: "HEAD" });
		assert.equal(response.headers.get("content-type"), "application/wasm");
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", args: ["--enable-unsafe-swiftshader"] });
		report.browser = browser.version();
		report.releaseSha256 = createHash("sha256").update(await fs.readFile(booth+"-offline.zip")).digest("hex");
		const context = await browser.newContext({ viewport: { width: 1280, height: 775 }, serviceWorkers: "block" });
		await context.route("**/*", (route) => {
			if (route.request().url().startsWith(root + "/")) return route.continue();
			report.external.push(route.request().url());
			return route.abort("internetdisconnected");
		});
		const game = await context.newPage();
		await game.addInitScript(() => {
			let phase = "";
			let lastFrame = 0;
			let droppedAt = 0;
			const intervals = [];
			const feedback = [];
			document.addEventListener("gullpost:state", ({ detail }) => {
				phase = detail.phase;
				if (droppedAt && detail.label.endsWith("Mail in flight")) {
					feedback.push(performance.now() - droppedAt);
					droppedAt = 0;
				}
			});
			window.addEventListener("keydown", (event) => {
				if (phase === "play" && event.code === "Space" && !event.repeat) droppedAt = performance.now();
			}, true);
			function measure(timestamp) {
				if (phase === "play") {
					if (lastFrame) intervals.push(timestamp - lastFrame);
					lastFrame = timestamp;
				} else {
					lastFrame = 0;
				}
				requestAnimationFrame(measure);
			}
			requestAnimationFrame(measure);
			window.gullpostMetrics = () => {
				const canvas = document.createElement("canvas");
				const gl = canvas.getContext("webgl2");
				const debug = gl?.getExtension("WEBGL_debug_renderer_info");
				const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : "unavailable";
				gl?.getExtension("WEBGL_lose_context")?.loseContext();
				return { intervals, feedback, renderer };
			};
		});
		const board = await context.newPage();
		for (const page of [game, board]) {
			page.on("pageerror", (error) => report.pageErrors.push(error.message));
			page.on("console", (entry) => {
				if (entry.type() === "error") report.consoleErrors.push(entry.text());
			});
		}
		await board.goto(root + "/board.html");
		await game.goto(root + "/");
		await game.bringToFront();
		await game.locator("#canvas").waitFor({ state: "visible", timeout: 25000 });
		await game.waitForFunction(() => document.documentElement.dataset.lease === "active", { timeout: 8000 });
		await game.screenshot({ path: path.join(evidence, "01-attract.png") });
		await game.mouse.click(1153,672);
		await game.waitForFunction(() => document.activeElement.id === "board-link",null,{timeout:1500});
		await game.screenshot({ path: path.join(evidence, "10-scoreboard-link.png") });
		await game.locator("#canvas").focus();
		await game.mouse.click(960, 671);
		await game.waitForFunction(() => Gullpost.state().panel === "settings", { timeout: 3500 });
		await game.screenshot({ path: path.join(evidence, "02-settings.png") });
		for (const [y, option] of [[294,"audio"],[365,"motion"],[436,"contrast"]]) {
			const before = await game.evaluate((name) => Gullpost.state()[name],option);
			await game.mouse.click(640,y);
			await game.waitForFunction(({name,value}) => Gullpost.state()[name] !== value,{name:option,value:before},{timeout:1000});
			await game.mouse.click(640,y);
			await game.waitForFunction(({name,value}) => Gullpost.state()[name] === value,{name:option,value:before},{timeout:1000});
		}
		await game.keyboard.press("Escape");
		await game.waitForFunction(() => Gullpost.state().panel === "");
		const cdp = await context.newCDPSession(game);
		async function memoryCheckpoint(turn) {
			await cdp.send("HeapProfiler.collectGarbage");
			const dom = await cdp.send("Memory.getDOMCounters");
			const heap = await cdp.send("Runtime.getHeapUsage");
			report.postCollectionCheckpoints.push({ turn, documents:dom.documents, nodes:dom.nodes,
				usedHeapBytes:heap.usedSize, backingStorageBytes:heap.backingStorageSize });
		}
		await memoryCheckpoint(0);
		if (picturesOnly) {
			report.pictureOnly = true;
			return;
		}
		const stopNames = ["Breakwater","Old Lantern","Sunward Shoal","East Lock","Salt Wharf","Tern Channel","Signal Point","Outer Light"];
		for (let index = 0; index < turns; index += 1) {
			const started = performance.now();
			await game.keyboard.press("Space");
			await game.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
			for (const [stop, name] of stopNames.entries()) {
				await game.waitForFunction((name) => Gullpost.state().label.startsWith(name), name, { timeout: 6500 });
				await delay([525, 1650, 500, 950, 630, 250, 2950, 1950][stop]);
				await game.keyboard.press("Space");
				await game.waitForFunction(() => !Gullpost.state().label.endsWith("Tap to drop"), null, { timeout: 1000 });
				await game.waitForFunction(() => /sealed|catch|Overboard/.test(Gullpost.state().label), null, { timeout: 1600 });
				if (index === 0 && [0,3,7].includes(stop)) {
					await game.screenshot({ path: path.join(evidence, "03-stop-" + (stop + 1) + ".png") });
				}
				if (index === 0 && stop === 3) {
					await game.setViewportSize({ width: 1024, height: 631 });
					await game.waitForFunction(() => document.getElementById("canvas").width === 1024,null,{ timeout:1000 });
					assert.equal(await game.evaluate(() => Gullpost.state().phase),"play");
					await game.setViewportSize({ width: 1280, height: 775 });
				}
			}
			await game.waitForFunction(() => Gullpost.state().phase === "results", null, { timeout: 6500 });
			const resultsAt = performance.now();
			await game.waitForFunction(() => /Daily rank/.test(Gullpost.state().label), null, { timeout: 1500 });
			await board.waitForFunction((count) => document.querySelectorAll("tbody tr").length === count,
				Math.min(index + 1, 10), { timeout: 1500 });
			const boardAt = performance.now();
			const count = await board.locator("#status").textContent();
			assert.equal(count, index === 0 ? "1 completed mail run today" : (index + 1) + " completed mail runs today");
			report.turns.push({ started, durationMs: Math.round(resultsAt - started),
				boardDelayMs: Math.round(boardAt - resultsAt), outcome: await game.locator("#game-status").textContent() });
			if (index === 0) await game.screenshot({ path: path.join(evidence, "04-postcard.png") });
			await memoryCheckpoint(index+1);
		}
		if (!quick) {
			const resetStarted = performance.now();
			await game.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 9000 });
			const returnedAt = performance.now();
			report.resetTimes.push(Math.round(returnedAt - resetStarted));
			report.autoResetFromLastStartMs = Math.round(returnedAt - report.turns.at(-1).started);
			await board.reload();
			await board.waitForFunction((turns) => document.querySelectorAll("tbody tr").length === Math.min(turns, 10), turns);
			await board.screenshot({ path: path.join(evidence, "05-board.png") });
			const spectator = await context.newPage();
			await spectator.goto(root + "/");
			await spectator.waitForFunction(() => document.documentElement.dataset.lease === "spectator");
			await spectator.close();
			await game.bringToFront();
			await game.setViewportSize({ width: 1920, height: 1135 });
			await game.screenshot({ path: path.join(evidence, "06-attract-1920.png") });
			await game.setViewportSize({ width: 390, height: 830 });
			await game.screenshot({ path: path.join(evidence, "07-touch.png") });
			await game.locator("#mobile-tap").click();
			await game.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
			await game.evaluate(() => window.dispatchEvent(new Event("blur")));
			await game.waitForFunction(() => Gullpost.state().phase === "paused");
			await game.screenshot({ path: path.join(evidence, "08-paused.png") });
			await game.evaluate(() => window.dispatchEvent(new Event("focus")));
			await game.getByRole("button",{ name:"Resume practice" }).click();
			await game.waitForFunction(() => Gullpost.state().phase === "play",null,{ timeout:4000 });
			await game.screenshot({ path: path.join(evidence, "09-practice.png") });
			await game.locator("#mobile-tap").click();
			await game.waitForFunction(() => Gullpost.state().label.endsWith("Mail in flight"),null,{ timeout:900 });
			await game.waitForFunction(() => Gullpost.state().label.includes("Too late"),null,{ timeout:10000 });
			await game.setViewportSize({ width:1280,height:775 });
			await game.screenshot({ path: path.join(evidence, "11-timeout.png") });
		}
		const metrics = await game.evaluate(() => window.gullpostMetrics());
		const percentile = (samples, fraction) => {
			const sorted = [...samples].sort((a,b) => a-b);
			return sorted[Math.min(sorted.length-1,Math.ceil(fraction*sorted.length)-1)];
		};
		report.hardware = require("node:os").cpus()[0].model;
		report.renderer = metrics.renderer;
		report.frameCount = metrics.intervals.length;
		report.frameIntervalP95 = percentile(metrics.intervals,0.95);
		report.framesUnder20msPercent = 100 * metrics.intervals.filter((interval) => interval <= 20).length / metrics.intervals.length;
		report.feedbackCount = metrics.feedback.length;
		report.feedbackP95 = percentile(metrics.feedback,0.95);
		assert.ok(report.feedbackCount >= turns*8,"Each injected drop must receive immediate feedback");
		assert.ok(report.feedbackP95 <= 100,"At least 95% of feedback should arrive within 100 ms");
		assert.ok(report.framesUnder20msPercent >= 95,"At least 95% of play frames should arrive within 20 ms");
		assert.ok(report.turns.every((turn) => turn.boardDelayMs <= 1000),"Healthy board should refresh within 1s");
		assert.deepEqual(report.external, []);
		assert.deepEqual(report.pageErrors, []);
		assert.deepEqual(report.consoleErrors, []);
	} finally {
		await fs.writeFile(path.join(evidence, "booth.json"), JSON.stringify(report, null, 2) + "\n");
		if (browser) await browser.close();
		server.kill();
	}
	console.log(JSON.stringify(report));
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
