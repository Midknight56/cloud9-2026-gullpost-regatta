"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { spawn } = require("node:child_process");
const { mkdir, readFile, writeFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const booth = path.join(__dirname, "..", "dist", "gullpost-0.5.0");
const evidence = path.join(booth, "..", "evidence-0.5.0");
const origin = "http://127.0.0.1:8765";
const target = Number(process.env.GULLPOST_TURNS || 100);
const report = { turns: [], blockedRemote: [], errors: [], checkpoints: [] };

async function phase(page) {
	return page.evaluate(() => Gullpost.state().phase);
}

async function run() {
	await mkdir(evidence, { recursive: true });
	const server = spawn("python", [path.join(booth,"serve.py")], { windowsHide: true, stdio: ["ignore","pipe","pipe"] });
	let browser;
	try {
		await new Promise((resolve, reject) => {
			server.once("exit", (code) => reject(Error("Booth server stopped with code " + code)));
			server.once("error", reject);
			server.stdout.once("data", resolve);
			server.stderr.once("data", (data) => reject(Error(String(data))));
		});
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", args: ["--enable-unsafe-swiftshader", "--mute-audio"] });
		report.browser = browser.version();
		report.releaseSha256 = createHash("sha256").update(await readFile(booth+"-offline.zip")).digest("hex");
		report.engine = "Godot 4.7.2.stable";
		report.hardware = require("node:os").cpus()[0].model;
		report.viewport = "1280 x 720 game";
		report.virtualStep = 200;
		const context = await browser.newContext({ viewport: { width: 1280, height: 775 }, serviceWorkers: "block" });
		await context.route("**/*", (route) => {
			if (route.request().url().startsWith(origin + "/")) return route.continue();
			report.blockedRemote.push(route.request().url());
			return route.abort("internetdisconnected");
		});
		const board = await context.newPage();
		const game = await context.newPage();
		const chosenDay = new Date(2026,10,18,12,0,0);
		await game.clock.install({ time: chosenDay });
		for (const page of [game, board]) {
			page.on("pageerror", (error) => report.errors.push(error.message));
			page.on("console", (entry) => { if (entry.type() === "error") report.errors.push(entry.text()); });
		}
		await board.goto(origin + "/board.html");
		await game.goto(origin + "/");
		await game.bringToFront();
		await game.locator("#canvas").waitFor({ state: "visible", timeout: 25000 });
		await game.waitForFunction(() => document.documentElement.dataset.lease === "active");
		await game.evaluate(() => { if (Gullpost.state().audio) Gullpost.receive("sound"); });
		assert.equal(await game.evaluate(() => Gullpost.state().audio),false);
		report.muted = true;
		const ahead = new Date(await game.evaluate(() => Date.now()) + 500);
		await game.clock.pauseAt(ahead);
		const cdp = await context.newCDPSession(game);
		const display = await context.newCDPSession(board);
		await cdp.send("Performance.enable");
		await display.send("Performance.enable");
		const advance = async (span) => {
			await Promise.all([game,board].map((page) => page.evaluate(async (milliseconds) => {
				// The pinned test clock is already installed in both documents.
				// Drive its bounded steps without registering a new navigation script per step.
				for (let elapsed=0;elapsed<milliseconds;elapsed+=200) {
					await globalThis.__pwClock.controller.fastForward(Math.min(200,milliseconds-elapsed));
				}
			},span)));
		};

		for (let turn = 0; turn < target; turn += 1) {
			const start = await game.evaluate(() => Date.now());
			await game.keyboard.press("Space");
			await advance(2200);
			assert.equal(await phase(game),"play", "Clock advance into the first slot");
			for (let slot = 0; slot < 8; slot += 1) {
				await game.keyboard.press("Space");
				if (slot < 7) await advance(5000);
			}
			await advance(4800);
			for (let catchup = 0; await phase(game) === "play" && catchup < 8; catchup += 1) await advance(200);
			const cutoff = await game.evaluate(() => Date.now());
			assert.equal(await phase(game),"results",
				JSON.stringify({ elapsed:cutoff-start,state:await game.evaluate(() => Gullpost.state()) }));
			let rows = await board.evaluate(() => GullpostBoard.readBoard());
			let boardDelay = 0;
			for (; rows.length < turn + 1 && boardDelay < 1000; boardDelay += 200) {
				await advance(200);
				rows = await board.evaluate(() => GullpostBoard.readBoard());
			}
			assert.equal(rows.length,turn+1);
			const newest = [...rows].sort((a,b) => b.finished-a.finished)[0];
			assert.equal(rows.filter((row) => row.id === newest.id).length,1);
			assert.ok(newest.caught <= 8);
			assert.match(newest.alias, /^[A-Za-z]+ [0-9]{3}$/);
			await advance(510);
			assert.equal(await board.locator("tbody tr").count(),Math.min(turn+1,10));
			report.turns.push({ turn: turn+1, durationMs: cutoff-start, boardDelayVirtualMs: boardDelay,
				points: newest.points, scoreCount: rows.length });
			if ((turn + 1) % 10 === 0 || turn === 0) {
				await cdp.send("HeapProfiler.collectGarbage");
				await display.send("HeapProfiler.collectGarbage");
				const gameData = await cdp.send("Performance.getMetrics");
				const boardData = await display.send("Performance.getMetrics");
				const metric = Object.fromEntries(gameData.metrics.map(({name,value}) => [name,value]));
				const boardMetric = Object.fromEntries(boardData.metrics.map(({name,value}) => [name,value]));
				report.checkpoints.push({ turn:turn+1, gameNodes:metric.Nodes, documents:metric.Documents,
					heapBytes:metric.JSHeapUsedSize, boardNodes:boardMetric.Nodes,
					boardHeapBytes:boardMetric.JSHeapUsedSize, boardRows:Math.min(turn+1,10) });
				console.log("Completed " + (turn + 1) + " of " + target);
				await writeFile(path.join(evidence,"booth-repeat.json"),JSON.stringify(report,null,2)+"\n");
			}
		}
		await advance(15200);  // the score screen stays 15 seconds
		assert.equal(await phase(game),"attract");
		assert.equal(new Set((await board.evaluate(() => GullpostBoard.readBoard())).map((row) => row.id)).size,target);
		await cdp.detach();
		await display.detach();
		assert.deepEqual(report.errors,[]);
		assert.deepEqual(report.blockedRemote,[]);
	} finally {
		await writeFile(path.join(evidence,"booth-repeat.json"),JSON.stringify(report,null,2)+"\n");
		if (browser) await browser.close();
		server.kill();
	}
}

run().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
