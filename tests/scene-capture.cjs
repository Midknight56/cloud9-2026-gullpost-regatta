"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { inflateSync } = require("node:zlib");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const repo = path.join(__dirname, "..");
const release = path.join(repo, "dist", "gullpost-0.5.0");
const origin = "http://127.0.0.1:8766";
const output = process.env.GULLPOST_SHOTS || path.join(repo, "docs", "evidence", "0.5.0");
const ferryNames = ["Breakwater", "Old Lantern", "Sunward Shoal", "East Lock", "Salt Wharf", "Tern Channel", "Signal Point", "Outer Light"];
const dropTimes = [2000, 750, 2460, 950, 635, 3100, 2190, 2210];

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

function pixel(image, x, y) {
	const offset = y * image.stride + x * image.channels;
	return [image.pixels[offset], image.pixels[offset + 1], image.pixels[offset + 2],
		image.channels === 4 ? image.pixels[offset + 3] : 255];
}

function colorDistance(first, second) {
	return Math.max(Math.abs(first[0] - second[0]), Math.abs(first[1] - second[1]), Math.abs(first[2] - second[2]));
}

async function clickCanvas(page, x, y) {
	const box = await page.locator("#canvas").boundingBox();
	assert.ok(box, "game canvas has no rendered bounds");
	await page.mouse.click(box.x + x * box.width / 1280, box.y + y * box.height / 720);
}

async function main() {
	if (os.freemem() < 8 * 1024 * 1024 * 1024) throw Error(`Scene capture stopped: ${os.freemem()} bytes free; 8 GB is required.`);
	assert.ok(await fs.stat(path.join(release, "index.pck")).catch(() => null), "Run tools/package.ps1 before capturing the exported stage.");
	await fs.mkdir(output, { recursive: true });
	const server = spawn("python", [path.join(release, "serve.py"), "--port", "8766"],
		{ cwd: repo, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
	let browser;
	try {
		await new Promise((resolve, reject) => {
			server.once("exit", (code) => reject(Error(`Packaged scene server exited with code ${code}`)));
			server.once("error", reject);
			server.stdout.once("data", resolve);
			server.stderr.once("data", (data) => reject(Error(String(data))));
		});
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", headless: true,
			args: ["--enable-unsafe-swiftshader", "--mute-audio"] });
		const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: "block" });
		await context.route("**/*", (route) => route.request().url().startsWith(origin + "/")
			? route.continue() : route.abort("internetdisconnected"));
		const page = await context.newPage();
		const pageErrors = [];
		const consoleErrors = [];
		page.on("pageerror", (error) => pageErrors.push(error.message));
		page.on("console", (entry) => { if (entry.type() === "error") consoleErrors.push(entry.text()); });
		await page.goto(origin + "/");
		await page.locator("#canvas").waitFor({ state: "visible", timeout: 30000 });
		await page.waitForFunction(() => document.documentElement.dataset.lease === "active", null, { timeout: 10000 });
		await page.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 10000 });

		const capture = async (name) => page.locator("#canvas").screenshot({ path: path.join(output, `scene-${name}.png`) });
		const titlePng = decodePng(await capture("title"));
		const harbor = decodePng(await fs.readFile(path.join(repo, "art", "harbor-c.png")));
		const crane = decodePng(await fs.readFile(path.join(repo, "art", "crane-pier-c.png")));
		assert.ok(Math.abs(titlePng.width / titlePng.height - 1280 / 720) < 0.01,
			`title canvas aspect=${titlePng.width}x${titlePng.height}`);
		const scenePixel = (x, y) => pixel(titlePng, Math.round(x * titlePng.width / 1280), Math.round(y * titlePng.height / 720));
		const platePixel = (x, y) => pixel(harbor, Math.round(x * harbor.width / 1280), Math.round(y * harbor.height / 720));
		const sky = scenePixel(700, 200);
		const skySource = platePixel(700, 200);
		const sea = scenePixel(1200, 600);
		const seaSource = platePixel(1200, 600);
		assert.ok(colorDistance(sky, skySource) <= 35, `title sky pixel ${sky} differs from harbor plate ${skySource}`);
		assert.ok(colorDistance(sea, seaSource) <= 35, `title sea pixel ${sea} differs from harbor plate ${seaSource}`);
		const tower = scenePixel(341, 453);
		const towerSource = pixel(crane, Math.round((341 + 228) / 1.117), Math.round((453 + 47) / 1.117));
		const towerAlpha = towerSource[3] / 255;
		const harborUnderTower = platePixel(341, 453);
		const expectedTower = towerSource.slice(0, 3).map((channel, index) => Math.round(channel * towerAlpha + harborUnderTower[index] * (1 - towerAlpha)));
		assert.ok(towerAlpha > 0.8, `crane test pixel is not opaque enough: ${towerSource}`);
		assert.ok(colorDistance(tower, expectedTower) <= 45, `rendered tower pixel ${tower} differs from picture ${expectedTower}`);
		assert.ok(colorDistance(tower, [219, 148, 76]) > 25, `tower still has the old vector polygon colour: ${tower}`);
		console.log(`title canvas pixels: sky=${sky}, sea=${sea}, tower=${tower}`);

		const setMotion = async (reduced) => {
			const before = await page.evaluate(() => Gullpost.state().motion);
			if (before !== reduced) {
				await clickCanvas(page, 1022, 364);
				await page.waitForFunction((value) => Gullpost.state().motion === value, reduced, { timeout: 2000 });
			}
		};
		await clickCanvas(page, 832, 666);
		await page.waitForFunction(() => Gullpost.state().panel === "settings", null, { timeout: 3000 });
		await setMotion(false);
		await clickCanvas(page, 1030, 564);
		await page.waitForFunction(() => Gullpost.state().panel === "", null, { timeout: 1500 });
		await capture("motion-on");
		await clickCanvas(page, 832, 666);
		await page.waitForFunction(() => Gullpost.state().panel === "settings", null, { timeout: 3000 });
		await setMotion(true);
		await clickCanvas(page, 1030, 564);
		await page.waitForFunction(() => Gullpost.state().panel === "", null, { timeout: 1500 });
		await capture("motion-off");
		await clickCanvas(page, 832, 666);
		await page.waitForFunction(() => Gullpost.state().panel === "settings", null, { timeout: 3000 });
		await setMotion(false);
		await clickCanvas(page, 1030, 564);
		await page.waitForFunction(() => Gullpost.state().panel === "", null, { timeout: 1500 });

		await page.locator("#canvas").focus();
		await page.keyboard.press("Space");
		await page.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
		const grades = new Set();
		for (const [stop, ferryName] of ferryNames.entries()) {
			await page.waitForFunction((name) => Gullpost.state().label.startsWith(name), ferryName, { timeout: 6500 });
			if (stop === 0) await capture("held-bag");
			const began = performance.now();
			await delay(Math.max(0, dropTimes[stop] - (performance.now() - began)));
			await page.keyboard.press("Space");
			if (stop === 0) {
				await page.waitForFunction(() => Gullpost.state().label.includes("Mail in flight"), null, { timeout: 700 });
				await capture("flying-bag");
			}
			await page.waitForFunction(() => /Hatch sealed|Deck catch|Overboard|Too late/.test(Gullpost.state().label), null, { timeout: 2200 });
			const label = await page.evaluate(() => Gullpost.state().label);
			const grade = label.includes("Hatch sealed") ? 100 : label.includes("Deck catch") ? 60 : label.includes("Overboard") ? 0 : null;
			if (grade !== null && !grades.has(grade)) {
				await capture(`still-${grade}`);
				grades.add(grade);
			}
		}
		await page.waitForFunction(() => Gullpost.state().phase === "results", null, { timeout: 6500 });
		await page.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 15000 });
		await clickCanvas(page, 418, 666);
		await page.waitForFunction(() => Gullpost.state().phase === "cue", null, { timeout: 3500 });
		await page.waitForFunction(() => Gullpost.state().phase === "play", null, { timeout: 4000 });
		await capture("practice");
		assert.deepEqual([...grades].sort((a, b) => a - b), [0, 60, 100], `ranked run did not show all score states: ${[...grades]}`);
		assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
		assert.deepEqual(consoleErrors, [], `console errors: ${consoleErrors.join("; ")}`);
		console.log("saved title, held/flying bag, still 100/60/0, practice and motion on/off frames to " + output);
		await context.close();
	} finally {
		await browser?.close();
		if (server.exitCode === null && server.signalCode === null) {
			const stopped = new Promise((resolve) => server.once("exit", resolve));
			server.kill();
			await stopped;
		}
	}
}

main().catch((error) => { console.error(error); process.exitCode = 1; });