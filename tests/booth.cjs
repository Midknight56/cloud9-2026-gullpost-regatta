"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const fallback = process.env.GULLPOST_NO_ATLAS === "1";
const bare = process.env.GULLPOST_BARE === "1";
const repo = path.join(__dirname, "..", bare ? "dist/bare-0.5.0" : fallback ? "dist/fallback-0.5.0" : "");
const instrumented = process.env.GULLPOST_PROBES === "1";
const picturesOnly = process.env.GULLPOST_PICTURES === "1";
const evidence = path.join(repo, "dist", "evidence-0.5.0", picturesOnly ? "preview" : instrumented ? "output" : "");
const booth = path.join(repo, "dist", "extract-0.5.0");
const zip = path.join(repo,"dist","gullpost-0.5.0-offline.zip");
const root = "http://127.0.0.1:8765";
const turns = Number(process.env.GULLPOST_TURNS || 2);
const quick = process.env.GULLPOST_QUICK === "1";

async function clickCanvas(page,x,y) {
	const box = await page.locator("#canvas").boundingBox();
	assert.ok(box,"game canvas has no rendered bounds");
	await page.mouse.click(box.x + x * box.width / 1280,box.y + y * box.height / 720);
}

// Measure the actual composited HUD. Timestamp receipt before PNG decoding.
// There is no dependency on the game's phase event to decide when a pixel changed.
async function countdown(page,session) {
	const box = await page.locator("#canvas").boundingBox();
	const requested = performance.now();
	const shot = await session.send("Page.captureScreenshot",{
		format:"png", fromSurface:true, clip:{x:box.x+960*box.width/1280-4,y:box.y+341*box.height/720-6,width:16,height:12,scale:1}
	});
	const received = performance.now();
	const rgba = await page.evaluate(async data => {
		const bytes = Uint8Array.from(atob(data), c=>c.charCodeAt(0));
		const bitmap = await createImageBitmap(new Blob([bytes],{type:"image/png"}));
		const sample = new OffscreenCanvas(bitmap.width,bitmap.height).getContext("2d");
		sample.drawImage(bitmap,0,0);
		bitmap.close();
		return [...sample.getImageData(4,6,1,1).data];
	},shot.data);
	return {requested,received,rgba,png:shot.data};
}

async function main() {
	execFileSync("python",["-B",path.join(repo,"tests","package_check.py"),"--extract"],{windowsHide:true});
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
		for (const [file,type] of Object.entries({
			"index.wasm":"application/wasm","index.pck":"application/octet-stream","index.js":"text/javascript",
			"postmark.svg":"image/svg+xml","booth-guide.html":"text/html","board.html":"text/html",
			"GODOT-NOTICES.txt":"text/plain","site.css":"text/css"
		})) {
			const response = await fetch(root + "/" + file, { method: "HEAD" });
			assert.equal(response.status,200);
			assert.equal(response.headers.get("content-type").split(";")[0],type);
			(report.served ||= []).push({file,status:response.status,type});
		}
		report.extracted = true;
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", args: ["--enable-unsafe-swiftshader", "--mute-audio"] });
		report.browser = browser.version();
		report.releaseSha256 = createHash("sha256").update(await fs.readFile(zip)).digest("hex");
		const context = await browser.newContext({ viewport: { width: 1280, height: 775 }, serviceWorkers: "block" });
		await context.route("**/*", (route) => {
			if (route.request().url().startsWith(root + "/")) return route.continue();
			report.external.push(route.request().url());
			return route.abort("internetdisconnected");
		});
		const game = await context.newPage();
		if (instrumented) await game.addInitScript(require("./output-probes.cjs"));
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
		await board.waitForFunction(() => document.querySelector("#status").textContent === "No completed mail runs today.");
		await game.goto(root + "/");
		await game.bringToFront();
		await game.locator("#canvas").waitFor({ state: "visible", timeout: 25000 });
		await game.waitForFunction(() => document.documentElement.dataset.lease === "active", { timeout: 8000 });
		await game.screenshot({ path: path.join(evidence, "01-attract.png") });
		await clickCanvas(game,620,666);
		await game.waitForFunction(() => Gullpost.state().panel === "help");
		await game.screenshot({ path:path.join(evidence,"01-help.png") });
		await game.keyboard.press("Escape");
		await game.waitForFunction(() => Gullpost.state().panel === "");
		const [opened] = await Promise.all([context.waitForEvent("page",{ timeout:4000 }),clickCanvas(game,1075,666)]);
		await opened.waitForLoadState();
		assert.equal(new URL(opened.url()).pathname,"/board.html");
		assert.equal(await opened.evaluate(() => window.opener),null);
		await opened.close();
		await game.bringToFront();
		await game.locator("#board-link").focus();
		await game.screenshot({ path: path.join(evidence, "10-scoreboard-link.png") });
		await game.locator("#canvas").focus();
		await clickCanvas(game,832,666);
		await game.waitForFunction(() => Gullpost.state().panel === "settings", null, { timeout: 3500 });
		await game.screenshot({ path: path.join(evidence, "02-settings.png") });
		await clickCanvas(game,831,564);
		await game.waitForFunction(()=>Gullpost.state().panel === "credits");
		await game.screenshot({ path:path.join(evidence,"02-credits.png") });
		await game.keyboard.press("Escape");
		await game.waitForFunction(()=>Gullpost.state().panel === "settings");
		// The canvas is letterboxed differently at each viewport size; use its 1280x720 coordinates instead of page pixels.
		for (const [y, option] of [[236,"audio"],[300,"music"],[364,"motion"],[428,"contrast"]]) {
			const before = await game.evaluate((name) => Gullpost.state()[name],option);
			await clickCanvas(game,1022,y);
			await game.waitForFunction(({name,value}) => Gullpost.state()[name] !== value,{name:option,value:before},{timeout:1000});
			await clickCanvas(game,1022,y);
			await game.waitForFunction(({name,value}) => Gullpost.state()[name] === value,{name:option,value:before},{timeout:1000});
		}
		await game.keyboard.press("Escape");
		await game.waitForFunction(() => Gullpost.state().panel === "");
		const cdp = await context.newCDPSession(game);
		const pixels = [];
		async function memoryCheckpoint(turn) {
			await cdp.send("HeapProfiler.collectGarbage");
			const dom = await cdp.send("Memory.getDOMCounters");
			const heap = await cdp.send("Runtime.getHeapUsage");
			report.postCollectionCheckpoints.push({ turn, documents:dom.documents, nodes:dom.nodes, jsListeners:dom.jsEventListeners,
				usedHeapBytes:heap.usedSize, backingStorageBytes:heap.backingStorageSize });
		}
		await memoryCheckpoint(0);
		if (instrumented) {
			await delay(2700);
			await game.screenshot({path:path.join(evidence,"01-ghost-stamp.png")});
		}
		if (picturesOnly) {
			report.pictureOnly = true;
			await game.keyboard.press("Space");
			await game.waitForFunction(()=>Gullpost.state().phase==="play");
			await game.screenshot({path:path.join(evidence,"perch.png")});
			await game.keyboard.press("Space");
			await delay(65);
			await game.screenshot({path:path.join(evidence,"flight.png")});
			await game.waitForFunction(()=>/sealed|catch|Overboard/.test(Gullpost.state().label));
			await delay(220);
			await game.screenshot({path:path.join(evidence,"landing.png")});
			assert.deepEqual([...report.pageErrors,...report.consoleErrors,...report.external],[]);
			return;
		}
		const stopNames = ["Breakwater","Old Lantern","Sunward Shoal","East Lock","Salt Wharf","Tern Channel","Signal Point","Outer Light"];
		for (let index = 0; index < turns; index += 1) {
			const started = performance.now();
			if (index === 1) report.manualHandoffAtMs = Math.round(started-report.turns[0].started);
			await game.keyboard.press("Space");
			await game.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
			if (!index) await game.screenshot({ path:path.join(evidence,"02-ready.png") });
			let computed = 0;
			const outcomes = [];
			for (const [stop, name] of stopNames.entries()) {
				await game.waitForFunction((name) => Gullpost.state().label.startsWith(name), name, { timeout: 6500 });
				const stopAt = performance.now();
				if (instrumented) await delay(100);
				const before = instrumented ? await countdown(game,cdp) : undefined;
				await delay([2000,750,2460,950,635,3100,2190,2210][stop]-(performance.now()-stopAt));
				const pressed = performance.now();
				await game.keyboard.press("Space");
				if (instrumented) {
					const captures = [];
					let after;
					do {
						after = await countdown(game,cdp);
						captures.push(after);
					} while (after.rgba[1] > 100 && performance.now()-pressed < 380);
					const elapsed = after.received-pressed;
					const interval = after.received-(captures.at(-2)?.received || pressed);
					pixels.push({pressed,elapsed,interval,before,captures});
					await fs.writeFile(path.join(evidence,"pixels.json"),JSON.stringify(pixels));
					assert.ok(before.rgba[0]<130 && before.rgba[1]>190 && before.rgba[2]>140,JSON.stringify(before.rgba));
					assert.ok(after.rgba[0]>=10 && after.rgba[0]<50 && after.rgba[2]>48,JSON.stringify(after.rgba));
				}
				await game.waitForFunction(() => !Gullpost.state().label.endsWith("Tap to drop"), null, { timeout: 1000 });
				await game.waitForFunction(() => /sealed|catch|Overboard/.test(Gullpost.state().label), null, { timeout: 1600 });
				const outcome = await game.evaluate(() => Gullpost.state().label);
				computed += outcome.includes("Hatch sealed") ? 100 : outcome.includes("Deck catch") ? 60 : 0;
				outcomes.push(outcome);
				if (index === 0) {
					await delay(210);
					await game.screenshot({ path: path.join(evidence, "03-stop-" + (stop + 1) + ".png") });
				}
				if (index === 0 && stop === 3) {
					await game.setViewportSize({ width: 1024, height: 631 });
					try {
						// Float links without reserving rows or resizing the play field.
						await game.waitForFunction(() => {
							const canvas = document.getElementById("canvas");
							const rect = canvas.getBoundingClientRect();
							const aspect = canvas.clientWidth / canvas.clientHeight;
							return canvas.width === Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio)) &&
								canvas.clientWidth === 1024 && canvas.clientHeight === 576 && canvas.height === Math.round(576 * Math.min(2, devicePixelRatio)) &&
								Math.abs(aspect - 16 / 9) <= (16 / 9) * 0.01 &&
								rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
						}, null, { timeout:1000 });
					} catch (error) {
						console.error("Canvas resize state",await game.evaluate(() => {
							const canvas = document.getElementById("canvas");
							return { width:canvas.width,height:canvas.height,clientWidth:canvas.clientWidth,clientHeight:canvas.clientHeight,
								windowWidth:innerWidth,windowHeight:innerHeight };
						}));
						throw error;
					}
					assert.equal(await game.evaluate(() => Gullpost.state().phase),"play");
					await game.setViewportSize({ width: 1280, height: 775 });
					await game.waitForFunction(() => {
						const canvas = document.getElementById("canvas");
						return canvas.clientWidth === 1280 && canvas.clientHeight === 720 &&
							canvas.width === Math.round(1280 * Math.min(2, devicePixelRatio));
					});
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
			const latest = await board.evaluate(async () => (await GullpostBoard.readBoard()).sort((a,b) => b.finished-a.finished)[0]);
			assert.equal(latest.points,computed);
			assert.equal(await game.evaluate(() => Number(Gullpost.state().label.split(" ")[0])),computed);
			report.turns.push({ started, durationMs: Math.round(resultsAt - started),computed,outcomes,
				boardDelayMs: Math.round(boardAt - resultsAt), outcome: await game.locator("#game-status").textContent() });
			if (index === 0) {
				await delay(300);
				await game.screenshot({ path: path.join(evidence, "04-postcard.png") });
				if (turns > 1) await delay(4250);
			}
			await memoryCheckpoint(index+1);
		}
		if (!quick) {
			const resetStarted = performance.now();
			await game.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 16000 });
			const returnedAt = performance.now();
			report.resetTimes.push(Math.round(returnedAt - resetStarted));
			report.autoResetFromLastStartMs = Math.round(returnedAt - report.turns.at(-1).started);
			await memoryCheckpoint("auto reset");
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
			if (instrumented) await delay(740);
			await game.evaluate(() => window.dispatchEvent(new Event("focus")));
			await game.getByRole("button",{ name:"Resume practice" }).click();
			await game.waitForFunction(() => Gullpost.state().phase === "play",null,{ timeout:4000 });
			await game.screenshot({ path: path.join(evidence, "09-practice.png") });
			await game.locator("#mobile-tap").click();
			await game.waitForFunction(() => Gullpost.state().label.endsWith("Mail in flight"),null,{ timeout:900 });
			await game.waitForFunction(() => Gullpost.state().label.includes("Too late"),null,{ timeout:10000 });
			await game.setViewportSize({ width:1280,height:775 });
			await game.screenshot({ path: path.join(evidence, "11-timeout.png") });
			if (instrumented) {
				// Exercise the same preference callbacks mid-practice. Results above
				// are a separate, untouched two-visitor session.
				await delay(480);
				await game.evaluate(()=>Gullpost.receive("music"));
				await delay(2300);
				await game.evaluate(()=>Gullpost.receive("sound"));
				await delay(1600);
			}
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
		report.slowIntervalsMs = metrics.intervals.filter(interval=>interval>20).map(ms=>Number(ms.toFixed(2)));
		report.feedbackCount = metrics.feedback.length;
		report.feedbackP95 = percentile(metrics.feedback,0.95);
		if (instrumented) {
			const data = await game.evaluate(() => window.outputMetrics());
			await fs.writeFile(path.join(evidence,"samples.json"),JSON.stringify(data));
			const parts = [];
			for(let n=0;n<data.blocks;n+=100) {
				parts.push(Buffer.from(await game.evaluate(([start,end]) => window.waveBlock(start,end),[n,Math.min(n+100,data.blocks)]),"base64"));
			}
			const pcm = Buffer.concat(parts);
			const header = Buffer.alloc(44);
			header.write("RIFF"); header.writeUInt32LE(36+pcm.length,4); header.write("WAVEfmt ",8);
			header.writeUInt32LE(16,16); header.writeUInt16LE(1,20); header.writeUInt16LE(1,22);
			header.writeUInt32LE(data.audio.rate,24); header.writeUInt32LE(data.audio.rate*2,28);
			header.writeUInt16LE(2,32); header.writeUInt16LE(16,34); header.write("data",36);
			header.writeUInt32LE(pcm.length,40);
			await fs.writeFile(path.join(evidence,"game.wav"),Buffer.concat([header,pcm]));
			report.audio = {peak:data.audio.peak,clipping:data.audio.clipping,frames:data.audio.frames,
				rate:data.audio.rate,voices:data.voices};
			assert.equal(data.audio.frames*2,pcm.length);
			assert.equal(data.voices.started,data.voices.ended,"No active sample sources after master mute");
			const peak = (from,to) => Math.max(...data.audio.blocks.filter(b=>b.t>=from && b.t<to).map(b=>b.peak));
			// The first event of each start card: its words change once more when the key is up.
			const cues = data.events.filter((e,i,all)=>e.phase==="cue" && all[i-1]?.phase!=="cue");
			const paused = data.events.find(e=>e.phase==="paused");
			const reset = data.events.find(e=>e.t>cues[1].t && e.phase==="attract");
			const end = data.audio.blocks.at(-1).t;
			const effects = data.events.find(e=>e.phase==="play" && !e.music && e.audio);
			const mute = data.events.find(e=>e.phase==="play" && !e.audio);
			const timedOut = data.events.find(e=>e.label.includes("Too late"));
			report.audio.windows = {
				title:peak(0,cues[0].t-100),first:peak(cues[0].t,cues[1].t),second:peak(cues[1].t,reset.t),
				reset:peak(reset.t+450,cues[2].t-100),pause:peak(paused.t+340,cues[3].t-80),
				timeout:peak(timedOut.t,timedOut.t+450),effects:peak(effects.t+300,mute.t-100),mute:peak(mute.t+400,end)
			};
			for (const name of ["title","reset","pause","mute"]) assert.equal(report.audio.windows[name],0,name);
			for (const name of ["first","second","effects","timeout"]) assert.ok(report.audio.windows[name]>0.01,name);
			report.visible = {count:pixels.length,p95:percentile(pixels.map(p=>p.elapsed),0.95),
				intervalP95:percentile(pixels.map(p=>p.interval),0.95),
				samples:pixels.map(p=>({ms:p.elapsed,interval:p.interval,captures:p.captures.length,
					before:p.before.rgba,after:p.captures.at(-1).rgba})),
				clock:"Host monotonic ms before key injection through first returned changed PNG, includes capture and transport."};
			assert.equal(report.visible.count,turns*8);
			assert.ok(report.visible.p95 <= 100);
			assert.ok(report.audio.peak > 0.01 && report.audio.clipping === 0);
		}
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
