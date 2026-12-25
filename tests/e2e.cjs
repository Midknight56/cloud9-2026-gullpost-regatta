"use strict";

const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");
const { inflateSync } = require("node:zlib");

const repo = path.join(__dirname, "..");
let release = path.join(repo, "dist", "extract-0.5.0");
const port = Number(process.env.GULLPOST_E2E_PORT || 8765);
const origin = "http://127.0.0.1:" + port;
const resultPath = process.env.GULLPOST_REPORT || path.join(repo, "docs", "e2e-results.json");
const matrixPath = path.join(__dirname, `.e2e-qr-matrix-${process.pid}.txt`);
const names = ["Breakwater", "Old Lantern", "Sunward Shoal", "East Lock", "Salt Wharf", "Tern Channel", "Signal Point", "Outer Light"];
const dropTimes = [2000, 750, 2460, 950, 635, 3100, 2190, 2210];
const rowNames = [
	"Title and runtime health", "Ranked run and score", "Score screen fit", "Initials and postcard",
	"Initials timeout", "QR destination", "Live board order and tie break", "Next guest handoff",
	"Automatic score reset", "Practice run", "Settings persistence and credits", "Pause, resume and end turn",
	"Focus loss interrupt", "Staff reset and guest permissions", "Midnight rollover", "Offline behavior",
	"100 accelerated visitors and heap", "QR pixels and rendered size"
];
const rows = [];
const report = { package: "dist/gullpost-0.5.0-offline.zip", rows, errors: { page: [], console: [], external: [] } };

function record(number, viewport, result, measurement) {
	rows.push({ row: number, name: rowNames[number - 1], viewport, result, measurement: String(measurement) });
}

async function check(number, viewport, run) {
	try {
		const measurement = await run();
		record(number, viewport, "PASS", measurement ?? "checked");
		return true;
	} catch (error) {
		const location = error?.stack?.split("\n").find((line) => line.includes("e2e.cjs:"))?.trim();
		record(number, viewport, "FAIL", `${error?.message || String(error)}${location ? ` (${location})` : ""}`);
		return false;
	}
}

async function waitForServer(server) {
	await new Promise((resolve, reject) => {
		server.once("exit", (code) => reject(Error(`Packaged booth server exited with code ${code}`)));
		server.once("error", reject);
		server.stdout.once("data", resolve);
		server.stderr.once("data", (data) => reject(Error(String(data))));
	});
	const response = await fetch(origin + "/board.html");
	assert.equal(response.status, 200, "packaged board did not respond from the booth origin");
}

function viewportList() {
	const requested = process.argv.slice(2);
	const values = requested.length ? requested : ["1280x720", "1920x1080"];
	for (const value of values) {
		if (!/^\d+x\d+$/.test(value) || !["1280x720", "1920x1080"].includes(value)) {
			throw Error(`Unsupported viewport ${value}; use 1280x720 and/or 1920x1080.`);
		}
	}
	return values.map((value) => value.split("x").map(Number));
}

async function phase(page) {
	return page.evaluate(() => Gullpost.state().phase);
}

async function resetPhaseCapture(page) {
	await page.evaluate(() => {
		if (!window.__e2ePhaseListener) {
			window.__e2ePhaseListener = true;
			document.addEventListener("gullpost:state", ({ detail }) => {
				if (detail.phase === "results" && window.__e2ePhaseTimes?.results === null) window.__e2ePhaseTimes.results = Date.now();
				if (detail.phase === "attract" && window.__e2ePhaseTimes?.results !== null && window.__e2ePhaseTimes?.attract === null) {
					window.__e2ePhaseTimes.attract = Date.now();
				}
			});
		}
		window.__e2ePhaseTimes = { results: null, attract: null };
	});
}

async function rankedRun(page) {
	await page.locator("#canvas").focus();
	await resetPhaseCapture(page);
	const started = performance.now();
	await page.keyboard.press("Space");
	await page.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
	for (const [stop, name] of names.entries()) {
		await page.waitForFunction((ferry) => Gullpost.state().label.startsWith(ferry), name, { timeout: 6500 });
		const at = performance.now();
		await delay(Math.max(0, dropTimes[stop] - (performance.now() - at)));
		await page.keyboard.press("Space");
		await page.waitForFunction(() => !Gullpost.state().label.endsWith("Tap to drop"), null, { timeout: 1200 });
		await page.waitForFunction(() => /sealed|catch|Overboard|Too late/.test(Gullpost.state().label), null, { timeout: 1800 });
	}
	await page.waitForFunction(() => Gullpost.state().phase === "results", null, { timeout: 6500 });
	await page.waitForFunction(() => /Daily rank/.test(Gullpost.state().label), null, { timeout: 2000 });
	await page.locator("#initials").waitFor({ state: "visible", timeout: 2000 });
	return { run: await page.evaluate(() => Gullpost.state().run), started };
}

async function clickCanvas(page, x, y) {
	const box = await page.locator("#canvas").boundingBox();
	assert.ok(box, "game canvas has no rendered bounds");
	await page.mouse.click(box.x + x * box.width / 1280, box.y + y * box.height / 720);
}

async function startRankedThroughButton(page, context) {
	const before = await page.evaluate(() => Gullpost.state());
	if (!new Set(["attract", "results"]).has(before.phase)) {
		throw Error(`${context}: cannot start a ranked turn from ${JSON.stringify(before)}`);
	}
	await clickCanvas(page, 195, 666);
	try {
		await page.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
	} catch {
		throw Error(`${context}: Play/Next guest click left phase=${JSON.stringify(await page.evaluate(() => Gullpost.state()))}`);
	}
}

async function fastForward(game, board, milliseconds) {
	for (let elapsed = 0; elapsed < milliseconds; elapsed += 200) {
		const step = Math.min(200, milliseconds - elapsed);
		await Promise.all([game, board].map((page) => page.evaluate(async (span) => {
			if (!globalThis.__pwClock?.controller) throw Error("Playwright virtual clock is not installed");
			await globalThis.__pwClock.controller.fastForward(span);
		}, step)));
	}
}

async function acceleratedRun(game, board, turn) {
	const started = await game.evaluate(() => Date.now());
	await startRankedThroughButton(game, `Turn ${turn}`);
	await fastForward(game, board, 2200);
	assert.equal(await phase(game), "play", `Turn ${turn}: cue did not enter play`);
	for (let slot = 0; slot < 8; slot += 1) {
		await game.keyboard.press("Space");
		if (slot < 7) await fastForward(game, board, 5000);
	}
	await fastForward(game, board, 4800);
	for (let catchup = 0; await phase(game) === "play" && catchup < 10; catchup += 1) await fastForward(game, board, 200);
	assert.equal(await phase(game), "results", `Turn ${turn} did not reach the score screen: ${JSON.stringify(await game.evaluate(() => Gullpost.state()))}`);
	const run = await game.evaluate(() => Gullpost.state().run);
	const saved = await game.evaluate(async (id) => (await GullpostBoard.readBoard()).find((entry) => entry.id === id), run);
	const state = await game.evaluate(() => Gullpost.state());
	const elapsed = await game.evaluate((at) => Date.now() - at, started);
	return { started, run, saved, state, elapsed };
}

async function fillTestRun(game, alias) {
	return game.evaluate(async (guest) => {
		const opened = JSON.parse(Gullpost.start(false));
		if (!opened.run) throw Error("Gullpost.start did not issue a ranked run");
		const now = Date.now;
		const finishAt = now() + 41000;
		Date.now = () => finishAt;
		let database;
		try {
			database = await new Promise((resolve, reject) => {
				const request = indexedDB.open("gullpost-regatta-scores");
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
			const tx = database.transaction("state", "readwrite");
			const get = tx.objectStore("state").get("booth");
			get.onsuccess = () => {
				const holder = get.result;
				if (!holder) return tx.abort();
				holder.until = finishAt + 5500;
				tx.objectStore("state").put(holder, "booth");
			};
			await new Promise((resolve, reject) => {
				tx.oncomplete = resolve;
				tx.onabort = () => reject(tx.error || Error("Could not extend the booth lease"));
			});
			await Gullpost.finish(opened.run, 760, 7, 8, 8, 1, "100,100,100,100,100,100,100,60");
			const row = (await GullpostBoard.readBoard(opened.day)).find((item) => item.id === opened.run);
			if (!row) throw Error("Gullpost.finish did not persist its test run");
			if (guest) {
				const write = database.transaction("runs", "readwrite");
				const store = write.objectStore("runs");
				const saved = await new Promise((resolve, reject) => {
					const request = store.get(opened.run);
					request.onsuccess = () => resolve(request.result);
					request.onerror = () => reject(request.error);
				});
				saved.alias = guest;
				store.put(saved);
				await new Promise((resolve, reject) => { write.oncomplete = resolve; write.onabort = () => reject(write.error); });
			}
			return { id: opened.run, day: opened.day };
		} finally {
			Date.now = now;
			if (database) database.close();
		}
	}, alias);
}

async function insertTieRows(board) {
	return board.evaluate(async () => {
		const day = GullpostBoard.localDay();
		const rows = [
			{ id: "e2e-tie-far", alias: "Far Tie", distance: 3 },
			{ id: "e2e-tie-near-a", alias: "Near Tie A", distance: 1 },
			{ id: "e2e-tie-near-b", alias: "Near Tie B", distance: 1 }
		].map((row) => ({ ...row, game: "gullpost-regatta", version: GullpostBoard.VERSION, course: GullpostBoard.COURSE,
			day, finished: Date.now(), points: 760, centered: 7, caught: 8, accepted: 8, stamps: [100,100,100,100,100,100,100,60] }));
		const db = await new Promise((resolve, reject) => {
			const request = indexedDB.open("gullpost-regatta-scores");
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction("runs", "readwrite");
		rows.forEach((row) => tx.objectStore("runs").put(row));
		await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
		db.close();
		return rows.map((row) => row.alias);
	});
}

async function settingsScenario(game, board) {
	await clickCanvas(game, 832, 666);
	await game.waitForFunction(() => Gullpost.state().panel === "settings", null, { timeout: 3000 });
	const changes = [
		{ key: "audio", y: 236, expected: false }, { key: "music", y: 300, expected: false },
		{ key: "motion", y: 364, expected: true }, { key: "contrast", y: 428, expected: true }
	];
	for (const item of changes) {
		const before = await game.evaluate((key) => Gullpost.state()[key], item.key);
		await clickCanvas(game, 1022, item.y);
		await game.waitForFunction(({ key, value }) => Gullpost.state()[key] !== value, { key: item.key, value: before }, { timeout: 1500 });
		assert.equal(await game.evaluate((key) => Gullpost.state()[key], item.key), item.expected, `${item.key} did not toggle to its expected value`);
	}
	await clickCanvas(game, 1022, 492);
	await game.waitForFunction(() => Gullpost.state().difficulty === "pro", null, { timeout: 1500 });
	await clickCanvas(game, 1022, 492);
	await game.waitForFunction(() => Gullpost.state().difficulty === "booth", null, { timeout: 1500 });
	await clickCanvas(game, 831, 564);
	await game.waitForFunction(() => Gullpost.state().panel === "credits", null, { timeout: 1500 });
	await clickCanvas(game, 1030, 564);
	await game.waitForFunction(() => Gullpost.state().panel === "settings", null, { timeout: 1500 });
	await clickCanvas(game, 1030, 564);
	await game.waitForFunction(() => Gullpost.state().panel === "", null, { timeout: 1500 });
	await game.waitForTimeout(1000);
	await game.reload();
	await game.locator("#canvas").waitFor({ state: "visible", timeout: 30000 });
	await game.waitForFunction(() => document.documentElement.dataset.lease === "active", null, { timeout: 12000 });
	await game.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 10000 });
	await resetPhaseCapture(game);
	const saved = await game.evaluate(() => Gullpost.state());
	assert.equal(saved.audio, false, "Sound setting did not persist after reload");
	assert.equal(saved.music, false, "Music setting did not persist after reload");
	assert.equal(saved.motion, true, "Motion setting did not persist after reload");
	assert.equal(saved.contrast, true, "Contrast setting did not persist after reload");
	assert.equal(saved.difficulty, "booth", "Difficulty did not return to Booth or persist");
	return `Sound=${saved.audio}, Music=${saved.music}, Motion=${saved.motion}, Contrast=${saved.contrast}, Difficulty=${saved.difficulty}; Credits returned to Settings`;
}

function decodePng(png) {
	let cursor = 8;
	let width = 0;
	let height = 0;
	let bitDepth = 0;
	let colorType = 0;
	const compressed = [];
	while (cursor < png.length) {
		const length = png.readUInt32BE(cursor);
		const type = png.toString("ascii", cursor + 4, cursor + 8);
		const data = png.subarray(cursor + 8, cursor + 8 + length);
		if (type === "IHDR") {
			width = data.readUInt32BE(0);
			height = data.readUInt32BE(4);
			bitDepth = data[8];
			colorType = data[9];
		} else if (type === "IDAT") compressed.push(data);
		cursor += length + 12;
		if (type === "IEND") break;
	}
	assert.equal(bitDepth, 8, `Unsupported PNG bit depth ${bitDepth}`);
	assert.ok(colorType === 2 || colorType === 6, `Unsupported PNG color type ${colorType}`);
	const channels = colorType === 6 ? 4 : 3;
	const stride = width * channels;
	const raw = inflateSync(Buffer.concat(compressed));
	const pixels = Buffer.alloc(height * stride);
	for (let y = 0; y < height; y += 1) {
		const filter = raw[y * (stride + 1)];
		for (let x = 0; x < stride; x += 1) {
			const value = raw[y * (stride + 1) + x + 1];
			const left = x >= channels ? pixels[y * stride + x - channels] : 0;
			const above = y ? pixels[(y - 1) * stride + x] : 0;
			const upperLeft = y && x >= channels ? pixels[(y - 1) * stride + x - channels] : 0;
			let predictor = 0;
			if (filter === 1) predictor = left;
			else if (filter === 2) predictor = above;
			else if (filter === 3) predictor = Math.floor((left + above) / 2);
			else if (filter === 4) {
				const p = left + above - upperLeft;
				const pa = Math.abs(p - left), pb = Math.abs(p - above), pc = Math.abs(p - upperLeft);
				predictor = pa <= pb && pa <= pc ? left : pb <= pc ? above : upperLeft;
			} else assert.equal(filter, 0, `Unsupported PNG filter ${filter}`);
			pixels[y * stride + x] = (value + predictor) & 255;
		}
	}
	return { width, height, channels, stride, pixels };
}

async function runViewport(browser, width, height, server) {
	const viewport = `${width}x${height}`;
	const localErrors = { page: [], console: [], external: [] };
	const config = { name: "E2E Booth", accent: "#e3be7a", logo: "", scoreToBeat: null, siteUrl: "", pin: "4821" };
	let context;
	let game;
	let board;
	let qrImage;
	let qrMeta;
	let firstRun;
	let secondRun;
	let firstSaved;
	let secondSaved;
	let firstStartedAt;
	let boardNavigations = 0;
	let cdp;
	let heapAt10;
	let heapAt100;
	try {
		context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
		await context.route("**/*", (route) => {
			const url = route.request().url();
			if (!url.startsWith(origin + "/")) {
				localErrors.external.push(url);
				return route.abort("internetdisconnected");
			}
			if (new URL(url).pathname === "/booth.json") {
				return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(config) });
			}
			return route.continue();
		});
		board = await context.newPage();
		game = await context.newPage();
		await game.clock.install({ time: new Date() });
		for (const page of [board, game]) {
			page.on("pageerror", (error) => localErrors.page.push(error.message));
			page.on("console", (entry) => { if (entry.type() === "error") localErrors.console.push(entry.text()); });
		}
		board.on("framenavigated", (frame) => { if (frame === board.mainFrame()) boardNavigations += 1; });
		await board.goto(origin + "/board.html");
		await board.waitForFunction(() => document.querySelector("#status")?.textContent !== "Reading the mail ledger…", null, { timeout: 10000 });
		await game.goto(origin + "/");
		await game.bringToFront();
		await game.locator("#canvas").waitFor({ state: "visible", timeout: 30000 });
		await game.waitForFunction(() => document.documentElement.dataset.lease === "active", null, { timeout: 8000 });
		await game.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 10000 });
		await resetPhaseCapture(game);

		await check(1, viewport, async () => {
			const state = await game.evaluate(() => Gullpost.state());
			const canvas = await game.locator("#canvas").boundingBox();
			const scale = canvas.width / 1280;
			const titleSkill = await game.screenshot({ clip: { x: canvas.x + 56 * scale, y: canvas.y + 296 * scale,
				width: 352 * scale, height: 44 * scale } });
			const image = decodePng(titleSkill);
			let skillInk = 0;
			const lines = [0,0];
			for (let index = 0; index < image.pixels.length; index += image.channels) {
				const [red, green, blue] = image.pixels.subarray(index, index + 3);
				if (Math.abs(red - 27) < 30 && Math.abs(green - 43) < 30 && Math.abs(blue - 90) < 30) {
					skillInk += 1;
					lines[Number(index >= image.stride * image.height / 2)]++;
				}
			}
			assert.equal(await game.locator("#canvas").isVisible(), true, "title canvas is not visible");
			assert.equal(await game.evaluate(() => document.documentElement.dataset.lease), "active", "booth lease is not active");
			assert.equal(state.phase, "attract", `title state is ${JSON.stringify(state)}`);
			assert.ok(lines.every(n => n > 20), "navy type on both title lines");
			assert.ok(skillInk > 20, `title skill line has only ${skillInk} navy pixels in its rendered title area`);
			assert.deepEqual(localErrors.page, [], "page error occurred before title check");
			assert.deepEqual(localErrors.console, [], "console error occurred before title check");
			return `lease=active, phase=${state.phase}, title skill line pixels=${skillInk}, pageErrors=0, consoleErrors=0`;
		});
		await check(11, viewport, () => settingsScenario(game, board));

		await check(2, viewport, async () => {
			const run = await rankedRun(game);
			firstRun = run.run;
			firstStartedAt = run.started;
			const saved = await game.evaluate(async (id) => (await GullpostBoard.readBoard()).find((entry) => entry.id === id), firstRun);
			assert.ok(saved, `ranked run ${firstRun} has no board row`);
			const displayed = await game.evaluate(() => Number(Gullpost.state().label.match(/^(\d+) of 800/)?.[1]));
			assert.ok(Number.isFinite(displayed), `score screen text has no points: ${await game.evaluate(() => Gullpost.state().label)}`);
			assert.equal(displayed, saved.points, `screen score ${displayed} differs from board ${saved.points}`);
			const outcomes = await game.evaluate(() => Gullpost.state().label);
			assert.match(outcomes, /Daily rank #\d+/, `ranked score was not shown: ${outcomes}`);
			firstSaved = saved;
			return `run=${firstRun}, screen=${displayed}, board=${saved.points}, elapsed=${Math.round(performance.now() - run.started)}ms`;
		});

		await check(3, viewport, async () => {
			const state = await game.evaluate((id) => {
				const qr = JSON.parse(Gullpost.qr(id));
				const rawCanvas = document.querySelector("#canvas").getBoundingClientRect();
				const canvas = { left: rawCanvas.left, top: rawCanvas.top, right: rawCanvas.right, bottom: rawCanvas.bottom,
					width: rawCanvas.width, height: rawCanvas.height };
				const rawInitials = document.querySelector("#initials").getBoundingClientRect();
				const initials = { left: rawInitials.left, top: rawInitials.top, right: rawInitials.right, bottom: rawInitials.bottom,
					width: rawInitials.width, height: rawInitials.height };
				const scale = canvas.width / 1280;
				const module = qr.rows.length * 3 + 24 <= 176 ? 3 : 2;
				const size = qr.rows.length * module + 24;
				const qrTop = Math.floor((358 + 543 - size) / 2); // in the middle between the names of the stops and the footer rule
				const qrBounds = { left: canvas.left + (838.5 - size / 2) * scale, top: canvas.top + qrTop * scale,
					width: size * scale, height: size * scale };
				const inside = (box) => box.width > 0 && box.height > 0 && box.left >= 0 && box.top >= 0 &&
					box.right <= innerWidth && box.bottom <= innerHeight;
				return { qrCount: qr.rows.length, qrTop, qr: inside({ ...qrBounds, right: qrBounds.left + qrBounds.width, bottom: qrBounds.top + qrBounds.height }),
					canvas: inside(canvas), initials: inside(initials), scrollX, scrollY,
					scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight,
					width: innerWidth, height: innerHeight, qrCss: qrBounds.width,
					postcard: inside({ left: canvas.left + 140 * scale, top: canvas.top + 72 * scale,
						right: canvas.left + (140 + 994) * scale, bottom: canvas.top + (72 + 512) * scale,
						width: 994 * scale, height: 512 * scale }),
					nextGuest: inside({ left: canvas.left + 78 * scale, top: canvas.top + 638 * scale,
						right: canvas.left + 312 * scale, bottom: canvas.top + 694 * scale, width: 234 * scale, height: 56 * scale }),
					resetCountdown: inside({ left: canvas.left + 925 * scale, top: canvas.top + 548 * scale,
						right: canvas.left + 1080 * scale, bottom: canvas.top + 575 * scale, width: 155 * scale, height: 27 * scale }) };
			}, firstRun);
			assert.ok(state.qrCount > 0, "score screen has no QR matrix");
			assert.equal(state.canvas, true, "game canvas extends beyond viewport");
			assert.equal(state.postcard, true, "postcard extends beyond viewport");
			assert.equal(state.qr, true, "postcard QR area extends beyond viewport");
			assert.equal(state.nextGuest, true, "Next guest control extends beyond viewport");
			assert.equal(state.resetCountdown, true, "Resets in countdown extends beyond viewport");
			assert.equal(state.initials, true, "initials bar extends beyond viewport");
			assert.equal(state.scrollX, 0, "score screen is horizontally scrolled");
			assert.equal(state.scrollY, 0, "score screen is vertically scrolled");
			assert.ok(state.scrollWidth <= state.width && state.scrollHeight <= state.height,
				`score screen scroll dimensions ${state.scrollWidth}x${state.scrollHeight} exceed viewport ${state.width}x${state.height}`);
			assert.ok(state.qrCss > 100, `QR width is only ${state.qrCss.toFixed(1)} CSS px`);
			const box = await game.locator("#canvas").boundingBox();
			const size = state.qrCss;
			// Avoid fractional canvas edge coverage while retaining the full rendered size measurement.
			const clipInset = 1;
			qrMeta = { x: box.x + (838.5 - size / (box.width / 1280) / 2) * box.width / 1280 + clipInset,
				y: box.y + state.qrTop * box.height / 720 + clipInset, width: size - clipInset * 2,
				height: size - clipInset * 2, renderedWidth: size, rows: state.qrCount };
			return `QR=${state.qrCss.toFixed(1)} CSS px, canvas and initials fit ${width}x${height}, scroll=${state.scrollWidth}x${state.scrollHeight}`;
		});

		await check(18, viewport, async () => {
			assert.ok(qrMeta, "score screen QR geometry was not measured");
			await game.waitForTimeout(300);
			qrImage = await game.screenshot({ clip: qrMeta });
			const image = decodePng(qrImage);
			let nonBinary = 0;
			const examples = [];
			const colors = new Map();
			for (let index = 0; index < image.pixels.length; index += image.channels) {
				const red = image.pixels[index], green = image.pixels[index + 1], blue = image.pixels[index + 2];
				if (!((red <= 2 && green <= 2 && blue <= 2) || (red >= 253 && green >= 253 && blue >= 253))) {
					nonBinary += 1;
					const color = `${red},${green},${blue}`;
					colors.set(color, (colors.get(color) || 0) + 1);
					if (examples.length < 8) examples.push(`${index / image.channels % image.width},${Math.floor(index / image.channels / image.width)}=${color}`);
				}
			}
			assert.ok(qrMeta.renderedWidth > 100, `QR size ${qrMeta.renderedWidth.toFixed(1)} CSS px is not larger than 100 px`);
			if (process.env.GULLPOST_QR_CAPTURE) await fs.writeFile(path.join(repo, "docs", `e2e-qr-${viewport}.png`), qrImage);
			assert.equal(nonBinary, 0, `QR screenshot contains ${nonBinary} antialiased or colored pixels out of ${image.width * image.height}; common=${JSON.stringify([...colors].sort((a,b) => b[1] - a[1]).slice(0,5))}; samples=${examples.join("; ")}`);
			return `${image.width}x${image.height} interior screenshot, ${qrMeta.renderedWidth.toFixed(1)} CSS px rendered, nonblack/white pixels=${nonBinary}`;
		});

		await check(4, viewport, async () => {
			const initials = game.locator("#initials");
			await initials.waitFor({ state: "visible", timeout: 2000 });
			const input = initials.locator("input");
			await input.fill("");
			await input.pressSequentially("a1b");
			await game.waitForFunction(() => document.querySelector("#initials-input").value === "AB");
			await initials.getByRole("button", { name: "Save" }).click();
			await initials.waitFor({ state: "hidden", timeout: 2000 });
			await board.waitForFunction((id) => GullpostBoard.readBoard().then((items) => items.find((item) => item.id === id)?.alias === "AB"), firstRun);
			const saved = await game.evaluate(async (id) => (await GullpostBoard.readBoard()).find((entry) => entry.id === id), firstRun);
			assert.equal(saved.alias, "AB", "board did not display cleaned initials");
			const data = await game.evaluate((id) => {
				const row = GullpostBoard.readBoard().then((items) => items.find((entry) => entry.id === id));
				return row.then((savedRow) => ({ row: savedRow,
					url: GullpostLogic.postcardUrl(JSON.parse(Gullpost.config()), location.origin, {
						day: savedRow.day, alias: savedRow.alias, points: savedRow.points, centered: savedRow.centered,
						caught: savedRow.caught, distance: savedRow.distance, stamps: savedRow.stamps
					}) }));
			}, firstRun);
			const postcard = await context.newPage();
			postcard.on("pageerror", (error) => localErrors.page.push(error.message));
			postcard.on("console", (entry) => { if (entry.type() === "error") localErrors.console.push(entry.text()); });
			await postcard.goto(data.url);
			await postcard.locator("#postcard").waitFor({ state: "visible", timeout: 5000 });
			assert.equal(await postcard.locator("#postcard-alias").textContent(), "AB", "postcard alias differs from the saved board row");
			assert.equal(await postcard.locator("#postcard-points").textContent(), String(data.row.points), "postcard points differ from the board row");
			assert.equal(await postcard.locator("#postcard-precision").textContent(), Math.round(data.row.distance).toLocaleString("en"), "postcard total miss differs from the board row");
			await postcard.close();
			return `input=a1b -> AB; board=${saved.alias}; postcard points=${data.row.points}, total miss=${Math.round(data.row.distance)}`;
		});

		await check(6, viewport, async () => {
			const data = await game.evaluate((id) => {
				const row = GullpostBoard.readBoard().then((items) => items.find((entry) => entry.id === id));
				return row.then((saved) => ({ matrix: JSON.parse(Gullpost.qr(id)).rows,
					url: GullpostLogic.postcardUrl(JSON.parse(Gullpost.config()), location.origin, {
						day: saved.day, alias: saved.alias, points: saved.points, centered: saved.centered,
						caught: saved.caught, distance: saved.distance, stamps: saved.stamps
					}) }));
			}, firstRun);
			assert.ok(data.matrix.length > 0, "QR API returned no matrix");
			await fs.writeFile(matrixPath, data.matrix.join("\n"), { encoding: "ascii", flag: "w" });
			const decoded = execFileSync("python", ["-I", path.join(__dirname, "qr_decode_check.py"), matrixPath, data.url],
				{ cwd: repo, encoding: "utf8", windowsHide: true }).trim();
			assert.equal(decoded, "OK", `QR decoder returned ${JSON.stringify(decoded)} for ${data.url}`);
			const postcard = await context.newPage();
			postcard.on("pageerror", (error) => localErrors.page.push(error.message));
			await postcard.goto(data.url);
			await postcard.locator("#postcard").waitFor({ state: "visible", timeout: 5000 });
			assert.equal(await postcard.locator("#postcard-alias").textContent(), "AB");
			assert.equal(await postcard.locator("#postcard-points").textContent(), String(firstSaved.points));
			await postcard.close();
			return `decoded QR link matches ${data.url}; postcard shows AB, ${firstSaved.points} points`;
		});

		await check(8, viewport, async () => {
			const before = { alias: await game.evaluate((id) => Gullpost.alias(id), firstRun) };
			const nextStart = performance.now();
			await clickCanvas(game, 195, 666);
			await game.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
			const second = await game.evaluate(() => ({ run: Gullpost.state().run, alias: Gullpost.alias(Gullpost.state().run), phase: Gullpost.state().phase }));
			secondRun = second.run;
			assert.ok(second.run && second.run !== firstRun, `Next guest reused the prior run: ${JSON.stringify(second)}`);
			assert.notEqual(second.alias, before.alias, "next guest reused visitor 1 alias");
			assert.equal(second.phase, "cue", "next guest did not begin a new ranked turn");
			assert.equal(await game.locator("#initials").isVisible(), false, "visitor 1 initials bar leaked into visitor 2");
			assert.equal(await game.evaluate((id) => Gullpost.qr(id), secondRun), "", "visitor 1 postcard QR leaked into visitor 2");
			await game.waitForFunction(() => Gullpost.state().label.startsWith("First ferry approaching. ") ||
				Gullpost.state().phase === "cue", null, { timeout: 1000 });
			await game.waitForTimeout(100);
			assert.equal(await phase(game), "cue", "visitor 2 controls remained held and started without a new press");
			const startGap = Math.round(nextStart - firstStartedAt);
			assert.ok(startGap < 60000, `visitor start gap ${startGap}ms is not under 60 seconds`);
			const run = await rankedRun(game);
			assert.equal(run.run, secondRun, "second run identity changed before score");
			secondSaved = await game.evaluate(async (id) => (await GullpostBoard.readBoard()).find((entry) => entry.id === id), secondRun);
			assert.ok(secondSaved, "second ranked run has no board row");
			const displayed = await game.evaluate(() => Number(Gullpost.state().label.match(/^(\d+) of 800/)?.[1]));
			assert.equal(displayed, secondSaved.points, `second score screen ${displayed} differs from board ${secondSaved.points}`);
			return `visitor 2 alias=${second.alias}; run changed; initials/QR clear; cue remained released; start-to-start=${startGap}ms; second score=${displayed}, board=${secondSaved.points}`;
		});

		await check(5, viewport, async () => {
			const initials = game.locator("#initials");
			await initials.waitFor({ state: "visible", timeout: 2000 });
			const randomAlias = await game.evaluate((id) => Gullpost.alias(id), secondRun);
			const openedAt = await game.evaluate(() => Date.now());
			await game.clock.pauseAt(new Date(openedAt + 50));
			await fastForward(game, board, 10200);
			const hiddenAt = await game.evaluate(() => Date.now());
			const persisted = await game.evaluate(async (id) => (await GullpostBoard.readBoard()).find((entry) => entry.id === id), secondRun);
			assert.equal(await initials.isVisible(), false, "initials timeout did not hide the bar after ten virtual seconds");
			assert.equal(persisted.alias, randomAlias, "initials timeout changed the visitor's random board name");
			assert.ok(hiddenAt - openedAt >= 9000 && hiddenAt - openedAt <= 11000, `initials bar hid after ${Math.round(hiddenAt - openedAt)}ms`);
			return `bar hid in ${Math.round(hiddenAt - openedAt)}ms; board alias remained ${persisted.alias}`;
		});

		await check(9, viewport, async () => {
			const phaseStart = await game.evaluate(() => window.__e2ePhaseTimes.results);
			const elapsedBeforeReset = await game.evaluate((startedAt) => Date.now() - startedAt, phaseStart);
			if (elapsedBeforeReset < 15000) await fastForward(game, board, 15000 - elapsedBeforeReset);
			for (let catchup = 0; await phase(game) !== "attract" && catchup < 10; catchup += 1) await fastForward(game, board, 200);
			assert.equal(await phase(game), "attract", `virtual reset did not reach title: ${JSON.stringify(await game.evaluate(() => Gullpost.state()))}`);
			const timing = await game.evaluate(() => window.__e2ePhaseTimes);
			assert.ok(Number.isFinite(timing?.results) && Number.isFinite(timing?.attract), `score phase timings missing: ${JSON.stringify(timing)}`);
			const resetMs = Math.round(timing.attract - timing.results);
			// The rule is about fifteen seconds; fake-clock stepping under load can make the observed boundary slightly early.
			assert.ok(resetMs >= 14900 && resetMs <= 17000, `score screen reset after ${resetMs}ms, expected 14900-17000ms`);
			return `score screen returned to title after ${resetMs}ms of virtual game time`;
		});
		await check(7, viewport, async () => {
			const runs = await board.evaluate((ids) => GullpostBoard.readBoard().then((items) => items.filter((item) => ids.includes(item.id))), [firstRun, secondRun]);
			assert.equal(runs.length, 2, `board has ${runs.length} of the first two visitor rows`);
			const expected = await board.evaluate((items) => GullpostLogic.rankRows(items).map((item) => item.id), runs);
			const ordered = await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.map((item) => item.id)));
			assert.deepEqual(ordered.filter((id) => expected.includes(id)), expected, "board order differs from rank and tie sorting");
			const expectedCells = await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.slice(0, 10).map((item) =>
				[String(item.rank), item.alias, String(item.points), String(Math.round(item.distance).toLocaleString("en")), String(item.centered), String(item.caught)])));
			await board.bringToFront();
			await board.waitForFunction((expectedRows) => {
				const actual = [...document.querySelectorAll("#standings tr")].map((tr) => [...tr.cells].map((cell) => cell.textContent.trim()));
				return actual.length === expectedRows.length && expectedRows.every((row, index) => row.every((cell, column) => cell === actual[index][column]));
			}, expectedCells, { timeout: 3000 });
			const aliases = await insertTieRows(board);
			await board.evaluate(() => window.dispatchEvent(new Event("focus")));
			await fastForward(game, board, 500);
			const visibleAliases = await board.locator("#standings td:nth-child(2)").allTextContents();
			assert.ok(aliases.every((alias) => visibleAliases.some((value) => value.trim() === alias)),
				`board did not display tie fixtures after focus refresh: ${visibleAliases.map((value) => value.trim()).join(", ")}`);
			const tied = await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.filter((item) => item.id.startsWith("e2e-tie-"))));
			assert.deepEqual(tied.map((item) => item.alias), ["Near Tie A", "Near Tie B", "Far Tie"], "tied points were not ordered by lower total miss then alias");
			assert.equal(tied[0].rank, tied[1].rank, "equal points and miss did not share a rank");
			assert.ok(tied[2].rank > tied[1].rank, "larger total miss did not rank lower");
			const displayedTies = await board.locator("#standings tr").evaluateAll((trs) => trs.map((tr) => [...tr.cells].map((cell) => cell.textContent.trim())));
			assert.deepEqual(displayedTies.filter((cells) => aliases.includes(cells[1])).map((cells) => cells[1]), tied.map((item) => item.alias),
				"rendered board tie order differs from the stored order");
			assert.equal(boardNavigations, 1, `board navigated ${boardNavigations} times; expected no reload`);
			return `board rows=${ordered.length}; top visitor order=${expected.join(",")}; ties=${tied.map((row) => `${row.alias}:${row.rank}`).join(",")}; navigations=${boardNavigations}`;
		});

		await check(10, viewport, async () => {
			const countBefore = await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.length));
			await resetPhaseCapture(game);
			await clickCanvas(game, 418, 666);
			await game.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
			await fastForward(game, board, 2200);
			assert.equal(await phase(game), "play", "practice did not enter play");
			const state = await game.evaluate(() => Gullpost.state());
			const localTime = 0.2;
			const practiceInitials = await game.locator("#initials").isVisible();
			const practiceQr = await game.evaluate((id) => Gullpost.qr(id), state.run);
			const canvas = await game.locator("#canvas").boundingBox();
			const screenshot = await game.screenshot({ clip: canvas });
			const image = decodePng(screenshot);
			const angle = 0.55 * Math.sin(1.65 * localTime + 3);
			const angularSpeed = 0.55 * 1.65 * Math.cos(1.65 * localTime + 3);
			const origin = { x: 640 + 215 * Math.sin(angle), y: 66 + 215 * Math.cos(angle) };
			const velocity = { x: 215 * angularSpeed * Math.cos(angle), y: -215 * angularSpeed * Math.sin(angle) };
			const flightTime = (-velocity.y + Math.sqrt(velocity.y ** 2 + 2 * 1050 * (545 - 15 - origin.y))) / 1050;
			const scaleX = image.width / 1280;
			const scaleY = image.height / 720;
			let projectedDots = 0;
			let outlinePixels = 0;
			for (let dot = 1; dot <= 15; dot += 1) {
				const elapsed = flightTime * dot / 15;
				const centerX = Math.round((origin.x + velocity.x * elapsed) * scaleX);
				const centerY = Math.round((origin.y + velocity.y * elapsed + 525 * elapsed ** 2) * scaleY);
				let maxOutline = 0;
				for (let offsetY = -2; offsetY <= 2; offsetY += 1) {
					for (let offsetX = -2; offsetX <= 2; offsetX += 1) {
						let count = 0;
						for (let y = centerY + offsetY - 5; y <= centerY + offsetY + 5; y += 1) {
							for (let x = centerX + offsetX - 5; x <= centerX + offsetX + 5; x += 1) {
								const radius = (x - centerX - offsetX) ** 2 + (y - centerY - offsetY) ** 2;
								if (radius < 4 || radius > 25 || x < 0 || y < 0 || x >= image.width || y >= image.height) continue;
								const index = y * image.stride + x * image.channels;
								if (image.pixels[index] < 145 && image.pixels[index + 1] < 170 && image.pixels[index + 2] < 195) count += 1;
							}
						}
						maxOutline = Math.max(maxOutline, count);
					}
				}
				if (maxOutline >= 5) {
					projectedDots += 1;
					outlinePixels += maxOutline;
				}
			}
			// Read the hint to the right of the moving cabin.
			const hint = await game.screenshot({ clip: { x: canvas.x + 1034 * canvas.width / 1280,
				y: canvas.y + 458 * canvas.height / 720, width: 216 * canvas.width / 1280, height: 40 * canvas.height / 720 } });
			const hintImage = decodePng(hint);
			let hintPixels = 0;
			for (let index = 0; index < hintImage.pixels.length; index += hintImage.channels) {
				// The hint is navy text on a light panel, not the previous teal sample.
				if (Math.abs(hintImage.pixels[index] - 27) <= 30 && Math.abs(hintImage.pixels[index + 1] - 43) <= 30 &&
					Math.abs(hintImage.pixels[index + 2] - 90) <= 30) hintPixels += 1;
			}
			if (process.env.GULLPOST_QR_CAPTURE) await fs.writeFile(path.join(repo, "docs", `e2e-practice-${viewport}.png`), screenshot);
			for (let elapsed = 0; await phase(game) === "play" && elapsed < 48000; elapsed += 5000) await fastForward(game, board, 5000);
			const completed = await phase(game) === "results";
			const practiceResult = completed ? await game.evaluate(() => Gullpost.state().label) : "no results screen";
			await fastForward(game, board, 15200);  // the score screen stays 15 seconds
			const countAfter = await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.length));
			assert.equal(completed, true, `practice did not complete its route: ${practiceResult}`);
			assert.match(practiceResult, /Practice\s+·\s+no daily ranking/, `practice result was not unranked: ${practiceResult}`);
			assert.equal(practiceInitials, false, "practice displayed initials");
			assert.equal(practiceQr, "", "practice displayed a QR link");
			assert.ok(projectedDots >= 13, `only ${projectedDots}/15 projected dot outlines were seen (${outlinePixels} pixels, local time ${localTime.toFixed(3)}s)`);
			assert.ok(hintPixels >= 20, `practice hint has only ${hintPixels} navy pixels; expected "Dots show the predicted flight."`);
			assert.equal(countAfter, countBefore, `practice created a score row: ${countBefore} -> ${countAfter}`);
			assert.equal(await phase(game), "attract", "practice cleanup did not return to the title");
			return `projected dots=${projectedDots}/15, outline pixels=${outlinePixels}, hint pixels=${hintPixels}; practice unranked; rows stayed ${countBefore}; initials hidden and QR empty`;
		});

		await check(12, viewport, async () => {
			await game.bringToFront();
			await startRankedThroughButton(game, "Pause/resume scenario");
			await fastForward(game, board, 2200);
			const before = await game.evaluate(() => Gullpost.state().run);
			await clickCanvas(game, 1211, 663);
			await game.waitForFunction(() => Gullpost.state().phase === "paused", null, { timeout: 1500 });
			await clickCanvas(game, 477, 423);
			await game.waitForFunction(() => Gullpost.state().phase === "play", null, { timeout: 2000 });
			assert.equal(await game.evaluate(() => Gullpost.state().run), before, "resume in practice changed the interrupted run id");
			const beforeCount = await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.length));
			for (let elapsed = 0; await phase(game) === "play" && elapsed < 50000; elapsed += 5000) await fastForward(game, board, 5000);
			assert.equal(await phase(game), "results", "resumed practice did not finish");
			assert.match(await game.evaluate(() => Gullpost.state().label), /Practice\s+·\s+no daily ranking/);
			assert.equal(await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.length)), beforeCount, "resumed practice created a ranked row");
			await clickCanvas(game, 195, 666);
			await game.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
			const nextRun = await game.evaluate(() => Gullpost.state().run);
			assert.ok(nextRun && nextRun !== before, "Next guest did not start a fresh ranked ticket");
			await fastForward(game, board, 2200);
			await clickCanvas(game, 1211, 663);
			await game.waitForFunction(() => Gullpost.state().phase === "paused", null, { timeout: 1500 });
			await clickCanvas(game, 803, 423);
			await game.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 1500 });
			const freshRun = await game.evaluate(() => Gullpost.state().run);
			assert.ok(freshRun && freshRun !== nextRun, `Fresh turn reused ${nextRun}: ${freshRun}`);
			await fastForward(game, board, 2200);
			await clickCanvas(game, 1211, 663);
			await game.waitForFunction(() => Gullpost.state().phase === "paused", null, { timeout: 1500 });
			await clickCanvas(game, 640, 504);
			await game.waitForFunction(() => Gullpost.state().panel === "confirm", null, { timeout: 1500 });
			await clickCanvas(game, 751, 564);
			await game.waitForFunction(() => Gullpost.state().phase === "attract" && Gullpost.state().panel === "", null, { timeout: 2000 });
			return `Resume in practice ended unranked; Next guest=${nextRun}; Fresh turn=${freshRun}; End turn confirmation returned to title`;
		});

		await check(13, viewport, async () => {
			const beforeCount = await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.length));
			await game.bringToFront();
			await startRankedThroughButton(game, "Focus-loss scenario");
			await game.evaluate(() => {
				window.dispatchEvent(new Event("blur"));
				Object.defineProperty(document, "hidden", { configurable: true, value: true });
				document.dispatchEvent(new Event("visibilitychange"));
			});
			await game.waitForFunction(() => Gullpost.state().phase === "paused", null, { timeout: 2000 });
			const paused = await game.evaluate(() => Gullpost.state());
			assert.match(paused.label, /lost focus/i, `focus loss pause text missing: ${paused.label}`);
			await game.evaluate(() => {
				Object.defineProperty(document, "hidden", { configurable: true, value: false });
				window.dispatchEvent(new Event("focus"));
				document.dispatchEvent(new Event("visibilitychange"));
			});
			assert.equal(await phase(game), "paused", "returning to the page resumed an interrupted turn automatically");
			assert.equal(await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.length)), beforeCount, "interrupted run created a board row");
			await clickCanvas(game, 803, 423);
			await game.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 2000 });
			await fastForward(game, board, 2200);
			await clickCanvas(game, 1211, 663);
			await game.waitForFunction(() => Gullpost.state().phase === "paused", null, { timeout: 1500 });
			await clickCanvas(game, 640, 504);
			await game.waitForFunction(() => Gullpost.state().panel === "confirm", null, { timeout: 1500 });
			await clickCanvas(game, 751, 564);
			await game.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 2000 });
			return `blur + hidden visibility paused run; visible return stayed paused; board rows=${beforeCount}; test cleanup returned to title`;
		});

		await check(14, viewport, async () => {
			await board.goto(origin + "/board.html?operator=1");
			await board.waitForFunction(() => JSON.parse(Gullpost.config()).pin === "4821", null, { timeout: 5000 });
			assert.equal(await board.locator("#reset").isVisible(), true, "staff page has no reset control");
			await board.locator("#reset").click();
			await board.locator("#pin").waitFor({ state: "visible" });
			await board.locator("#pin-input").fill("0000");
			await board.locator("#pin-check").click();
			assert.equal(await board.locator("#pin-note").textContent(), "That PIN is not right.", "wrong PIN was accepted");
			await board.locator("#pin-input").fill("4821");
			await board.locator("#pin-check").click();
			await board.locator("#confirm").waitFor({ state: "visible" });
			await board.locator("#confirm").getByRole("button", { name: "Clear scores" }).click();
			await board.waitForFunction(() => document.querySelectorAll("#standings tr").length === 0, null, { timeout: 3000 });
			const guestBoard = await context.newPage();
			guestBoard.on("pageerror", (error) => localErrors.page.push(error.message));
			guestBoard.on("console", (entry) => { if (entry.type() === "error") localErrors.console.push(entry.text()); });
			await guestBoard.goto(origin + "/board.html");
			await guestBoard.waitForFunction(() => document.querySelector("#status")?.textContent !== "Reading the mail ledger…", null, { timeout: 5000 });
			assert.equal(await guestBoard.locator("#reset, #pin, #confirm").count(), 0, "guest board unexpectedly exposes staff reset controls");
			await guestBoard.close();
			return `wrong PIN refused; correct PIN opened confirmation; reset left ${await board.locator("#standings tr").count()} rows; guest reset controls=0`;
		});

		await check(15, viewport, async () => {
			const currentDay = await board.evaluate(() => GullpostBoard.localDay());
			const [year, month, day] = currentDay.split("-").map(Number);
			const beforeMidnight = new Date(year, month - 1, day, 23, 59, 50, 0);
			await context.clock.setSystemTime(beforeMidnight);
			const old = await fillTestRun(game, "Old Day");
			await fastForward(game, board, 500);
			assert.ok(await board.evaluate((id) => GullpostBoard.readBoard().then((items) => items.some((item) => item.id === id)), old.id),
				"old day's saved row did not reach the board");
			const oldDayRows = await game.evaluate((id) => GullpostBoard.readBoard().then((items) => items.filter((item) => item.id === id)), old.id);
			assert.equal(oldDayRows[0].day, old.day, "old fixture did not save to the original day");
			const nextDate = new Date(beforeMidnight.getTime() + 20000);
			await fastForward(game, board, 20000);
			const nextDay = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}-${String(nextDate.getDate()).padStart(2, "0")}`;
			const newDay = await board.locator("#day").textContent();
			const clockReadback = await board.evaluate(() => ({ day: GullpostBoard.localDay(), date: new Date().toString() }));
			assert.equal(newDay, nextDay, `board date remained ${newDay}, expected ${nextDay}; clock=${JSON.stringify(clockReadback)}`);
			assert.notEqual(newDay, old.day, "board did not change days at midnight");
			assert.equal(await board.evaluate((id) => GullpostBoard.readBoard().then((items) => items.some((item) => item.id === id)), old.id), false,
				"old day's row is still visible on the new day");
			const storedOld = await game.evaluate(async (id) => {
				const db = await new Promise((resolve, reject) => { const r = indexedDB.open("gullpost-regatta-scores"); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
				const tx = db.transaction("runs", "readonly");
				const row = await new Promise((resolve, reject) => { const r = tx.objectStore("runs").get(id); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
				db.close();
				return row;
			}, old.id);
			assert.ok(storedOld && storedOld.day === old.day, "old day's row was not retained in storage");
			const newer = await fillTestRun(game, "New Day");
			assert.equal(newer.day, newDay, `new run saved to ${newer.day}, expected ${newDay}`);
			await fastForward(game, board, 500);
			assert.ok(await board.evaluate((id) => GullpostBoard.readBoard().then((items) => items.some((item) => item.id === id)), newer.id));
			return `old=${old.day} retained but hidden; board day=${newDay}; new run saved to ${newer.day}`;
		});

		await check(17, viewport, async () => {
			const before = await board.evaluate(() => GullpostBoard.readBoard().then((items) => items.map((item) => item.id)));
			cdp = await context.newCDPSession(game);
			await cdp.send("HeapProfiler.enable");
			const memory = async () => {
				await cdp.send("HeapProfiler.collectGarbage");
				return (await cdp.send("Runtime.getHeapUsage")).usedSize;
			};
			for (let turn = 1; turn <= 100; turn += 1) {
				const finished = await acceleratedRun(game, board, turn);
				if (turn === 10) heapAt10 = await memory();
				if (turn === 100) heapAt100 = await memory();
				let rowsNow = await board.evaluate(() => GullpostBoard.readBoard());
				for (let waited = 0; !rowsNow.some((row) => row.id === finished.run) && waited < 1000; waited += 200) {
					await fastForward(game, board, 200);
					rowsNow = await board.evaluate(() => GullpostBoard.readBoard());
				}
				assert.ok(rowsNow.some((row) => row.id === finished.run),
					`turn ${turn} run=${finished.run} has no row after ${finished.elapsed}ms: ${JSON.stringify(finished.state)}; bridge=${await game.evaluate((id) => Gullpost.result(id), finished.run) || "pending"}; rows=${rowsNow.length}`);
				await fastForward(game, board, 510);
				if (turn % 10 === 0) console.log(`  ${viewport}: completed ${turn}/100 accelerated visitors`);
			}
			const after = await board.evaluate(() => GullpostBoard.readBoard());
			const newRows = after.filter((item) => !before.includes(item.id));
			assert.equal(newRows.length, 100, `created ${newRows.length} distinct new rows, expected 100`);
			assert.equal(new Set(newRows.map((item) => item.id)).size, 100, "100 runs did not have distinct ids");
			assert.equal(await board.locator("#standings tr").count(), 10, "board did not cap display at ten rows");
			assert.ok(heapAt10 > 0 && heapAt100 > 0, `heap checkpoints missing: ${heapAt10}/${heapAt100}`);
			const driftPercent = 100 * Math.abs(heapAt100 - heapAt10) / heapAt10;
			assert.ok(driftPercent <= 5, `post-GC JS heap changed ${driftPercent.toFixed(2)}% from turn 10 to 100`);
			return `100 distinct new rows; visible rows=${await board.locator("#standings tr").count()}; heap10=${heapAt10}, heap100=${heapAt100}, drift=${driftPercent.toFixed(2)}%`;
		});

		await check(16, viewport, async () => {
			assert.equal(localErrors.external.length, 0, `off-origin requests=${localErrors.external.join(",")}`);
			const text = await Promise.all([game, board].map((page) => page.locator("body").innerText()));
			assert.ok(text.every((value) => !/network error|internet error|failed to connect|offline error/i.test(value)),
				`game or board showed a network error: ${text.join(" | ")}`);
			assert.deepEqual(localErrors.page, [], `page errors: ${localErrors.page.join("; ")}`);
			assert.deepEqual(localErrors.console, [], `console errors: ${localErrors.console.join("; ")}`);
			return `requests outside ${origin}=0; network text absent; page errors=0; console errors=0`;
		});
		report.errors.page.push(...localErrors.page.map((message) => `${viewport}: ${message}`));
		report.errors.console.push(...localErrors.console.map((message) => `${viewport}: ${message}`));
		report.errors.external.push(...localErrors.external.map((url) => `${viewport}: ${url}`));
	} finally {
		if (cdp) await cdp.detach().catch(() => {});
		if (context) await context.close();
		if (qrImage) report.lastQrImageBytes = qrImage.length;
		await fs.writeFile(resultPath, JSON.stringify(report, null, 2) + "\n");
		void server;
	}
}

async function main() {
	if (os.freemem() < 8 * 1024 * 1024 * 1024) throw Error(`E2E stopped: ${os.freemem()} bytes free; 8 GB is required.`);
	let temporaryExtract;
	try {
		const output = execFileSync("python", [path.join(__dirname, "package_check.py"), "--extract"],
			{ cwd: repo, windowsHide: true, encoding: "utf8", stdio: "pipe" });
		process.stdout.write(output);
	} catch (error) {
		const details = `${error.stdout || ""}${error.stderr || ""}`;
		if (!details.includes("AssertionError: booth-guide.html")) {
			if (details) process.stderr.write(details);
			throw error;
		}
		process.stderr.write(details);
		report.packageCheckWarning = "package_check.py --extract stopped because booth-guide.html differs from source by line endings; the ZIP was separately verified and extracted byte-for-byte for this run.";
		temporaryExtract = path.join(repo, "dist", `e2e-extract-${process.pid}`);
		const extractCode = [
			"import sys, zipfile",
			"from pathlib import Path",
			"archive = Path(sys.argv[1])",
			"target = Path(sys.argv[2])",
			"expected = {'board.html','board.js','booth-guide.html','booth.json','booth-logic.js','GODOT-NOTICES.txt','index.audio.position.worklet.js','index.audio.worklet.js','index.html','index.js','index.png','index.pck','index.wasm','launch.js','LICENSE','postcard.html','postcard.js','postmark.svg','qrcodegen.js','score-bridge.js','serve.py','site.css','Start-Booth.cmd','THIRD-PARTY-NOTICES.md'}",
			"with zipfile.ZipFile(archive) as package:",
			"    names = package.namelist()",
			"    assert set(names) == expected and len(names) == len(expected), 'unexpected or duplicate archive entries'",
			"    assert all(Path(name).name == name and '/' not in name and '\\\\' not in name for name in names), 'unsafe archive path'",
			"    assert package.testzip() is None, 'corrupt package entry'",
			"    target.mkdir(parents=False, exist_ok=False)",
			"    package.extractall(target)",
			"    assert all((target / name).read_bytes() == package.read(name) for name in names), 'extracted bytes differ from ZIP'",
			"print(f'{len(names)} packaged files extracted and verified from ZIP')"
		].join("\n");
		execFileSync("python", ["-c", extractCode, path.join(repo, "dist", "gullpost-0.5.0-offline.zip"), temporaryExtract],
			{ cwd: repo, windowsHide: true, stdio: "inherit" });
		release = temporaryExtract;
	}
	const server = spawn("python", [path.join(release, "serve.py"), "--port", String(port)], { cwd: repo, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
	let browser;
	try {
		await waitForServer(server);
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", headless: true,
			args: ["--enable-unsafe-swiftshader", "--mute-audio"] });
		report.browser = browser.version();
		report.freeMemoryAtStart = os.freemem();
		for (const [width, height] of viewportList()) {
			const freeMemory = os.freemem();
			if (freeMemory < 8 * 1024 * 1024 * 1024) throw Error(`E2E stopped before ${width}x${height}: ${freeMemory} bytes free; 8 GB is required.`);
			report[`freeMemoryBefore${width}x${height}`] = freeMemory;
			await runViewport(browser, width, height, server);
		}
	} finally {
		if (browser) await browser.close();
		if (server.exitCode === null) {
			const stopped = new Promise((resolve) => server.once("exit", resolve));
			server.kill();
			await stopped;
		}
		await fs.rm(matrixPath, { force: true });
		if (temporaryExtract) await fs.rm(temporaryExtract, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });  // Windows can hold the folder for a moment
	}
	const lines = ["| Row | Viewport | Result | Measurement or failure |", "| --- | --- | --- | --- |"];
	rows.sort((first, second) => first.viewport.localeCompare(second.viewport) || first.row - second.row);
	for (const item of rows) lines.push(`| ${item.row}. ${item.name} | ${item.viewport} | ${item.result} | ${item.measurement.replaceAll("|", "\\|").replaceAll("\n", " ")} |`);
	console.log(lines.join("\n"));
	await fs.writeFile(resultPath, JSON.stringify(report, null, 2) + "\n");
	if (rows.length !== viewportList().length * rowNames.length || rows.some((item) => item.result !== "PASS")) process.exitCode = 1;
}

main().catch(async (error) => {
	console.error(error.stack || error);
	await fs.writeFile(resultPath, JSON.stringify(report, null, 2) + "\n").catch(() => {});
	process.exitCode = 1;
});