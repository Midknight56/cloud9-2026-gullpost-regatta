"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdir, readFile, writeFile } = require("node:fs/promises");
const { createHash } = require("node:crypto");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const version = process.env.GULLPOST_MEMORY_VERSION || "0.4.1";
const booth = path.join(__dirname,"..","dist","gullpost-"+version);
const evidence = path.join(booth,"..","evidence-0.4.1");
const reportPath = path.join(evidence,"booth-memory-"+version+".json");
const origin = "http://127.0.0.1:8765";
const mode = process.env.GULLPOST_MEMORY_MODE || "all";
const virtualRuns = Number(process.env.GULLPOST_MEMORY_TURNS || 12);
const instrumentGL = process.env.GULLPOST_MEMORY_GL === "1";
const report = { version, instrumentGL, comparisons:[] };

async function ready(page, predicate, argument) {
	const result = await page.waitForFunction(predicate,argument,{ timeout:16000 });
	await result.dispose();
}

async function point(page, session) {
	await session.send("HeapProfiler.collectGarbage");
	const dom = await session.send("Memory.getDOMCounters");
	const heap = await session.send("Runtime.getHeapUsage");
	let detachedTrees = null;
	let retainedDetached = null;
	await session.send("DOM.enable");
	try {
		const result = await session.send("DOM.getDetachedDomNodes");
		detachedTrees = result.detachedNodes.length;
		retainedDetached = result.detachedNodes.reduce((n,tree) => n+tree.retainedNodeIds.length,0);
	} catch {
		// Some Chromium builds omit this experimental protocol method.
	} finally {
		await session.send("DOM.disable");
	}
	const live = await page.evaluate(() => {
		const all = document.createTreeWalker(document,NodeFilter.SHOW_ALL);
		let nodes = 1;
		while (all.nextNode()) nodes += 1;
		const GL = globalThis.gullpostMemoryGL;
		const tables = {};
		if (GL) {
			for (const name of ["buffers","vaos","syncs","textures","framebuffers"]) {
				const registry = GL[name];
				if (!registry) continue;
				tables[name] = { entries:registry.length, inUse:registry.reduce((n,object) => object ? n+1 : n,0) };
			}
		}
		return {
			nodes, gl:GL ? { nextId:GL.counter, tables } : null, elements: document.querySelectorAll("*").length,
			visibleRows: document.querySelectorAll("tbody tr").length,
			resourceCount: performance.getEntriesByType("resource").length
		};
	});
	return {
		documents:dom.documents, rendererNodes:dom.nodes, liveNodes:live.nodes,
		elements:live.elements, visibleRows:live.visibleRows, resourceCount:live.resourceCount,
		gl:live.gl, detachedTrees, retainedDetached, jsListeners:dom.jsEventListeners, jsHeapBytes:heap.usedSize,
		embedderHeapBytes:heap.embedderHeapUsedSize, backingStorageBytes:heap.backingStorageSize
	};
}

async function snapshot(page, session, label) {
	await session.send("HeapProfiler.collectGarbage");
	let dump = "";
	const chunk = ({ chunk }) => { dump += chunk; };
	session.on("HeapProfiler.addHeapSnapshotChunk",chunk);
	try {
		await session.send("HeapProfiler.takeHeapSnapshot",{ captureNumericValue:false });
	} finally {
		session.off("HeapProfiler.addHeapSnapshotChunk",chunk);
	}
	const raw = JSON.parse(dump);
	const { node_fields:fields, node_types:types } = raw.snapshot.meta;
	const type = fields.indexOf("type");
	const name = fields.indexOf("name");
	const bytes = fields.indexOf("self_size");
	const sizes = new Map();
	for (let index=0; index<raw.nodes.length; index+=fields.length) {
		const category = types[type][raw.nodes[index+type]];
		const instance = raw.strings[raw.nodes[index+name]];
		const label = category + " :: " + instance.slice(0,140);
		const item = sizes.get(label) || { name:label, count:0, bytes:0 };
		item.count += 1;
		item.bytes += raw.nodes[index+bytes];
		sizes.set(label,item);
	}
	await session.send("Runtime.releaseObjectGroup",{ objectGroup:"gullpost-memory-"+label });
	return [...sizes.values()].sort((a,b) => b.bytes-a.bytes).slice(0,20);
}

async function compare(browser, style) {
	const comparison = { mode:style, checkpoints:[],errors:[],external:[], steps:0 };
	report.comparisons.push(comparison);
	const context = await browser.newContext({ viewport:{ width:1280,height:775 },serviceWorkers:"block" });
	try {
		await context.route("**/*",async (route) => {
			const url = route.request().url();
			if (instrumentGL && url === origin+"/index.js") {
				const response = await route.fetch();
				const body = await response.text();
				const { marker,verify } = require("../tools/gl-pool.cjs");
				verify(body);
				assert.ok(body.includes(marker),"GL registry observer targets the pinned Godot template");
				const observer = marker+"globalThis.gullpostMemoryGL=GL;";
				return route.fulfill({ response, body:body.replace(marker,observer) });
			}
			if (url.startsWith(origin+"/")) return route.continue();
			comparison.external.push(url);
			return route.abort("internetdisconnected");
		});
		const board = await context.newPage();
		const game = await context.newPage();
		if (style !== "wall") await game.clock.install({ time:new Date(2026,10,18,12) });
		for (const page of [game,board]) {
			page.on("pageerror",(error) => comparison.errors.push(error.message));
			page.on("console",(message) => {
				if (message.type() === "error") comparison.errors.push(message.text());
			});
		}
		await board.goto(origin+"/board.html");
		await game.goto(origin+"/");
		await game.bringToFront();
		await game.locator("#canvas").waitFor({ state:"visible" });
		await ready(game,() => document.documentElement.dataset.lease === "active");
		if (style !== "wall") {
			await game.evaluate(() => { if (Gullpost.state().audio) Gullpost.receive("sound"); });
			assert.equal(await game.evaluate(() => Gullpost.state().audio),false);
		}
		comparison.muted = style !== "wall";
		const display = await context.newCDPSession(board);
		const canvas = await context.newCDPSession(game);
		if (style !== "wall") await game.clock.pauseAt(new Date(await game.evaluate(() => Date.now())+300));
		const checkpoint = async (turn) => {
			const entry = { turn, steps:comparison.steps, game:await point(game,canvas), board:await point(board,display) };
			comparison.checkpoints.push(entry);
			console.log(style,turn,"game",entry.game.jsHeapBytes,"board",entry.board.jsHeapBytes);
			await writeFile(reportPath,JSON.stringify(report,null,2)+"\n");
			return entry;
		};
		const displayStatus = () => game.evaluate(() => Gullpost.state().phase);
		const stored = () => board.evaluate(async () => (await GullpostBoard.readBoard()).length);
		const advance = async (span) => {
			for (let offset=0;offset<span;offset+=200) {
				const dt=Math.min(200,span-offset);
				comparison.steps += 1;
				if (style === "public-clock") {
					await game.clock.fastForward(dt);
				} else {
					// The pinned Playwright package exposes the installed clock in each document.
					// Reuse it directly to avoid adding a new navigation script on every tick.
					await Promise.all([game,board].map((page) => page.evaluate((step) => (
						globalThis.__pwClock.controller.fastForward(step)
					),dt)));
				}
			}
		};
		if (style === "wall") {
			const first = await checkpoint("warm");
			await delay(15000);
			await checkpoint("idle 15s");
			if (process.env.GULLPOST_MEMORY_HEAP === "1") first.heapClasses = await snapshot(game,canvas,"first");
			for (let turn=1;turn<=2;turn+=1) {
				const begin = performance.now();
				await game.keyboard.press("Space");
				for (let stop=0;stop<8;stop+=1) {
					const when = begin+2000+400+stop*5000;
					await delay(Math.max(1,when-performance.now()));
					await game.keyboard.press("Space");
				}
				await ready(game,() => ["results","paused"].includes(Gullpost.state().phase));
				const measuredState = await game.evaluate(() => Gullpost.state());
				assert.equal(measuredState.phase,"results",measuredState.label);
				await ready(board,(n) => document.querySelectorAll("tbody tr").length === n,turn);
				const sample = await checkpoint(turn);
				if (turn === 2 && process.env.GULLPOST_MEMORY_HEAP === "1") sample.heapClasses = await snapshot(game,canvas,"last");
			}
			assert.equal(await stored(),2);
		} else {
			await checkpoint(0);
			for (let turn=1;turn<=virtualRuns;turn+=1) {
				await game.keyboard.press("Space");
				await advance(2300);
				assert.equal(await displayStatus(),"play");
				for (let stop=0;stop<8;stop+=1) {
					await game.keyboard.press("Space");
					if (stop<7) await advance(5000);
				}
				await advance(5000);
				for (let catchup=0;await displayStatus() === "play" && catchup<=5;catchup+=1) await advance(200);
				assert.equal(await displayStatus(),"results");
				for (let retry=0;await stored()<turn && retry<5;retry+=1) await advance(200);
				assert.equal(await stored(),turn);
				await advance(500);
				assert.equal(await board.locator("tbody tr").count(),Math.min(10,turn));
				if (turn===1 || turn % 3===0 || turn===virtualRuns) await checkpoint(turn);
			}
		}
		await canvas.detach();
		await display.detach();
		assert.deepEqual(comparison.errors,[]);
		assert.deepEqual(comparison.external,[]);
	} finally {
		await context.close();
	}
}

async function main() {
	await mkdir(evidence,{ recursive:true });
	const zip = await readFile(booth+"-offline.zip");
	report.release = createHash("sha256").update(zip).digest("hex");
	const server = spawn("python",[path.join(booth,"serve.py")],{ windowsHide:true,stdio:["ignore","pipe","pipe"] });
	let browser;
	try {
		await new Promise((resolve,reject) => {
			server.once("exit",(code) => reject(Error("Booth server stopped "+code)));
			server.once("error",reject);
			server.stdout.once("data",resolve);
			server.stderr.once("data",(data) => reject(Error(String(data))));
		});
		browser = await chromium.launch({ channel:process.env.GULLPOST_CHANNEL || "chrome",
			args:["--enable-unsafe-swiftshader","--mute-audio"] });
		report.browser = browser.version();
		for (const style of ["public-clock","direct-clock","wall"]) {
			if (mode === "all" || mode === style || (mode === "virtual" && style !== "wall")) {
				await compare(browser,style);
			}
		}
	} finally {
		await writeFile(reportPath,JSON.stringify(report,null,2)+"\n");
		if (browser) await browser.close();
		server.kill();
	}
}

main().catch((error) => {
	console.error(error);
	process.exitCode=1;
});
