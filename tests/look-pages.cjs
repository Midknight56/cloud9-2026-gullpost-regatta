"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");
const GullpostLogic = require("../booth/booth-logic.js");

const root = "http://127.0.0.1:8765";
const origin = new URL(root).origin;
const booth = path.join(__dirname, "..", "booth");
const release = path.join(__dirname, "..", "dist", "gullpost-0.5.0");
const stageOrigin = "http://127.0.0.1:8766";
const pages = ["board.html", "postcard.html", "booth-guide.html", "shell.html"];
const backdropPages = ["board.html", "postcard.html", "booth-guide.html"];
const widths = [390, 1280, 1366, 1440, 1920];
// Set GULLPOST_SHOTS to a folder to keep one picture of the page links at each desktop size. The game itself is a stand-in here, so the page says that it could not load
const visualEvidence = process.env.GULLPOST_SHOTS;
const postcard = GullpostLogic.encodePostcard({ day: "2026-12-19", alias: "Gull 1", points: 380,
	centered: 2, caught: 5, distance: 321.5, stamps: [100, 100, 60, 60, 60, 0, 0, 0] });
const report = { cases: [], pageErrors: [], consoleErrors: [], failedRequests: [], externalRequests: [] };
// Python's own file server lets 5 calls wait in line. On a busy PC a page then loses a picture. This one holds 128, like booth/serve.py.
const FILE_SERVER = "import functools, http.server as web, sys; web.ThreadingHTTPServer.request_queue_size = 128; "
	+ "web.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(web.SimpleHTTPRequestHandler, directory=sys.argv[1])).serve_forever()";
const pillVisualFailures = [];
const baseFailures = [];
const letterFailures = [];

// The dark base of a button is a shadow with no blur. It ends 3 px or more above the bottom edge of the box that holds the button.
async function checkBases(page, label) {
	const outside = await page.evaluate(() => {
		const found = [];
		for (const element of document.querySelectorAll("body *")) {
			const box = element.getBoundingClientRect();
			const style = getComputedStyle(element);
			if (!box.width || !box.height || style.visibility === "hidden") continue;
			const base = Math.max(0, ...Array.from(style.boxShadow.matchAll(/(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px(?! inset)/g),
				(match) => Number(match[3]) === 0 ? Number(match[2]) + Number(match[4]) : 0));
			if (!base) continue;
			let holder = element.parentElement;
			while (holder !== document.body && parseFloat(getComputedStyle(holder).borderBottomWidth) === 0) holder = holder.parentElement;
			if (holder === document.body) continue;
			const clear = holder.getBoundingClientRect().bottom - parseFloat(getComputedStyle(holder).borderBottomWidth) - box.bottom - base;
			if (clear < 2.99) found.push(element.textContent.trim().slice(0, 30) + ": " + clear.toFixed(1) + " px");
		}
		return found;
	});
	if (outside.length) baseFailures.push(label + ", " + outside.join(", "));
}

async function countPixelsNear(page, screenshot, target, tolerance, sceneRect = null) {
	return page.evaluate(async ({ data, targetColor, channelTolerance, sampleRect }) => {
		const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
		const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const context = canvas.getContext("2d");
		context.drawImage(bitmap, 0, 0);
		bitmap.close();
		const left = sampleRect ? Math.floor(sampleRect.x * canvas.width / 1280) : 0;
		const top = sampleRect ? Math.floor(sampleRect.y * canvas.height / 720) : 0;
		const width = sampleRect ? Math.max(1, Math.ceil(sampleRect.width * canvas.width / 1280)) : canvas.width;
		const height = sampleRect ? Math.max(1, Math.ceil(sampleRect.height * canvas.height / 720)) : canvas.height;
		const pixels = context.getImageData(left, top, Math.min(width, canvas.width - left), Math.min(height, canvas.height - top)).data;
		let matches = 0;
		for (let offset = 0; offset < pixels.length; offset += 4) {
			if (targetColor.every((channel, index) => Math.abs(pixels[offset + index] - channel) <= channelTolerance)) matches += 1;
		}
		return matches;
	}, { data: screenshot.toString("base64"), targetColor: target, channelTolerance: tolerance, sampleRect: sceneRect });
}

async function screenshotPixel(page, screenshot, x, y) {
	return page.evaluate(async ({ data, stageX, stageY }) => {
		const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
		const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const context = canvas.getContext("2d");
		context.drawImage(bitmap, 0, 0);
		bitmap.close();
		const pixel = context.getImageData(Math.round(stageX * canvas.width / 1280), Math.round(stageY * canvas.height / 720), 1, 1).data;
		return Array.from(pixel).slice(0, 3);
	}, { data: screenshot.toString("base64"), stageX: x, stageY: y });
}

async function countNavyRowPixels(page, screenshot, box, verticalOffset) {
	return page.evaluate(async ({ data, bounds }) => {
		const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
		const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const context = canvas.getContext("2d");
		context.drawImage(bitmap, 0, 0);
		bitmap.close();
		const y = Math.floor(bounds.y + bounds.height + bounds.verticalOffset);
		if (y < 0 || y >= canvas.height) return 0;
		const left = Math.max(0, Math.ceil(bounds.x + bounds.width * 0.25));
		const right = Math.min(canvas.width, Math.floor(bounds.x + bounds.width * 0.75));
		const row = context.getImageData(left, y, Math.max(1, right - left), 1).data;
		let matches = 0;
		for (let offset = 0; offset < row.length; offset += 4) {
			if (Math.abs(row[offset] - 27) <= 35 && Math.abs(row[offset + 1] - 43) <= 35 && Math.abs(row[offset + 2] - 90) <= 35) matches += 1;
		}
		return matches;
	}, { data: screenshot.toString("base64"), bounds: { ...box, verticalOffset } });
}

// The names of the edges of the stage that are a black line. A window is almost never exactly 16 by 9, and the engine once filled the last pixel with black.
async function blackEdges(page, screenshot) {
	return page.evaluate(async (data) => {
		const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
		const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const context = canvas.getContext("2d");
		context.drawImage(bitmap, 0, 0);
		bitmap.close();
		const stage = document.getElementById("canvas").getBoundingClientRect();
		const left = Math.max(0, Math.floor(stage.left)), right = Math.min(canvas.width, Math.ceil(stage.right));
		const top = Math.max(0, Math.floor(stage.top)), bottom = Math.min(canvas.height, Math.ceil(stage.bottom));
		const black = (x, y, width, height) => {
			const strip = context.getImageData(x, y, width, height).data;
			let count = 0;
			for (let offset = 0; offset < strip.length; offset += 4) if (Math.max(strip[offset], strip[offset + 1], strip[offset + 2]) < 12) count += 1;
			return count > strip.length / 8;
		};
		const found = [];
		for (let step = 0; step < 2; step += 1) {
			if (black(left + step, top, 1, bottom - top)) found.push("left");
			if (black(right - 1 - step, top, 1, bottom - top)) found.push("right");
			if (black(left, top + step, right - left, 1)) found.push("top");
			if (black(left, bottom - 1 - step, right - left, 1)) found.push("bottom");
		}
		return found;
	}, screenshot.toString("base64"));
}

function colorNear(actual, expected, tolerance = 12) {
	return expected.every((channel, index) => Math.abs(actual[index] - channel) <= tolerance);
}

async function backdropStats(page, screenshot) {
	return page.evaluate(async (data) => {
		const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
		const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const context = canvas.getContext("2d");
		context.drawImage(bitmap, 0, 0);
		bitmap.close();
		const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
		const sums = [0, 0, 0];
		let luminanceSum = 0;
		let luminanceSumSquares = 0;
		const count = pixels.length / 4;
		for (let offset = 0; offset < pixels.length; offset += 4) {
			for (let channel = 0; channel < 3; channel += 1) sums[channel] += pixels[offset + channel];
			const luminance = pixels[offset] * 0.2126 + pixels[offset + 1] * 0.7152 + pixels[offset + 2] * 0.0722;
			luminanceSum += luminance;
			luminanceSumSquares += luminance * luminance;
		}
		const meanLuminance = luminanceSum / count;
		return {
			meanColor: sums.map((sum) => sum / count),
			luminanceDeviation: Math.sqrt(luminanceSumSquares / count - meanLuminance * meanLuminance)
		};
	}, screenshot.toString("base64"));
}

async function main() {
	if (visualEvidence) await fs.mkdir(visualEvidence, { recursive: true });
	const server = spawn("python", ["-c", FILE_SERVER, booth], { windowsHide: true, stdio: "ignore" });
	let browser;
	let stageServer;
	try {
		let serverReady = false;
		for (const start = Date.now(); Date.now() - start < 30000 && !serverReady;) {
			if (server.exitCode !== null) throw Error("Booth server stopped with code " + server.exitCode);
			try {
				const response = await fetch(root + "/site.css");
				serverReady = response.ok;
				await response.arrayBuffer();
			} catch {
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
		}
		assert.ok(serverReady, "Local booth server did not start");
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", headless: true, args: ["--mute-audio"] });
		report.browser = browser.version();
		for (const width of widths) {
			for (const filename of pages) {
				const viewportHeight = width === 390 ? 844 : width === 1280 ? 720 : width === 1366 ? 768 : width === 1440 ? 900 : 1080;
				const context = await browser.newContext({ viewport: { width, height: viewportHeight },
					serviceWorkers: "block" });
				await context.route("**/*", async (route) => {
					const url = new URL(route.request().url());
					if (url.origin !== origin) {
						report.externalRequests.push(url.href);
						return route.abort("internetdisconnected");
					}
					if (url.pathname === "/booth.json") {
						const source = await fs.readFile(path.join(booth, "booth.json"), "utf8");
						assert.equal(source, JSON.stringify({ name: "Cloud9 x JetBrains booth", accent: "#e3be7a", logo: "",
							scoreToBeat: null, siteUrl: "", pin: "" }));
						const config = JSON.parse(source);
						config.logo = filename === "board.html" && width === 390 ? "" : "gull-stand.png";
						return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(config) });
					}
					if (url.pathname === "/shell.html") {
						let html = await fs.readFile(path.join(booth, "shell.html"), "utf8");
						html = html.replace('src="$GODOT_URL"', 'src="shell-test-engine.js"').replace("$GODOT_CONFIG", "{}");
						return route.fulfill({ status: 200, contentType: "text/html", body: html });
					}
					if (url.pathname === "/shell-test-engine.js") {
						return route.fulfill({ status: 200, contentType: "text/javascript",
							body: "window.Engine = class { static isWebGLAvailable() { return true; } constructor() {} startGame() { return Promise.reject(new Error('test stub')); } };" });
					}
					return route.continue();
				});
				const page = await context.newPage();
				page.on("pageerror", (error) => report.pageErrors.push({ page: filename, width, error: error.message }));
				page.on("console", (entry) => {
					if (entry.type() === "error") report.consoleErrors.push({ page: filename, width, error: entry.text() });
				});
				page.on("requestfailed", (request) => report.failedRequests.push({ page: filename, width, url: request.url(), error: request.failure()?.errorText }));
				const hash = filename === "postcard.html" ? "#" + postcard : "";
				const configResponse = filename === "board.html"
					? page.waitForResponse((response) => new URL(response.url()).pathname === "/booth.json") : null;
				await page.goto(root + "/" + filename + hash);
				if (configResponse) await configResponse;
				await page.evaluate(async () => {
					await document.fonts.ready;
					await Promise.all([document.fonts.load('700 24px "Lilita One"'), document.fonts.load('600 24px "Fredoka"')]);
				});
				// An iPhone draws a bare arrow sign as a blue picture. The mark U+FE0E behind the sign asks for the plain one.
				const pictures = await page.evaluate(() => document.body.textContent.match(/[\p{Emoji}--[0-9#*\u00a9\u00ae\u2122]](?!\ufe0e)/gv) || []);
				if (pictures.length) letterFailures.push(filename + " at " + width + ", an iPhone draws a picture for " + pictures.join(" "));
				// Safari on an iPhone can make letters bigger by itself when the phone lies on its side. The pages ask it to leave them.
				const letters = await page.evaluate(() => getComputedStyle(document.documentElement).textSizeAdjust);
				if (letters !== "100%") letterFailures.push(filename + " at " + width + ", " + letters);
				if (filename === "board.html") {
					await page.waitForFunction(() => document.querySelector("#status")?.textContent !== "Reading the mail ledger…");
					await page.waitForFunction((showLogo) => {
						const logo = document.querySelector("#logo");
						const mascot = document.querySelector(".mast-mascot");
						return showLogo ? logo?.complete && logo.naturalWidth > 0
							: logo?.hidden && !logo.hasAttribute("src") && mascot?.complete && mascot.naturalWidth > 0;
					}, width !== 390);
					await page.evaluate(() => {
						if (!document.querySelector("#standings tr")) {
							const row = document.createElement("tr");
							for (const [index, text] of ["1", "Gull 1", "380", "322", "2", "5"].entries()) {
								const cell = document.createElement("td");
								cell.textContent = text;
								if (index === 0) cell.className = "rank-badge rank-gold";
								if (index === 2) {
									const score = document.createElement("span");
									score.className = "jelly";
									score.textContent = text;
									cell.replaceChildren(score);
								}
								row.append(cell);
							}
							document.querySelector("#standings").append(row);
						}
					});
				} else if (filename === "postcard.html") {
					await page.locator("#postcard").waitFor({ state: "visible" });
				} else if (filename === "shell.html") {
					await page.waitForFunction(() => document.querySelector("#recovery")?.hidden === false);
				}
				const checks = await page.evaluate(() => {
					function rgb(value) {
						const match = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
						return match ? { color: match.slice(1, 4).map(Number), alpha: match[4] === undefined ? 1 : Number(match[4]) } : null;
					}
					function luminance(color) {
						const channels = color.map((value) => value / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2);
						return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
					}
					function contrast(first, second) {
						const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
						return (light + 0.05) / (dark + 0.05);
					}
					function solidBackground(element) {
						for (let current = element; current; current = current.parentElement) {
							const background = rgb(getComputedStyle(current).backgroundColor);
							if (background && background.alpha === 1) return background.color;
						}
						return [255, 255, 255];
					}
					const contrastElements = [];
					for (const selector of ["h1", "h2", "p", "dt", "dd", ".eyebrow", ".board-table tbody td",
						".postcard-stats dt", ".postcard-stats dd", ".stamp-label", ".stamp-ferry", ".stamp-mark", "code", "a:not(.action)", "button", ".action"]) {
						for (const element of document.querySelectorAll(selector)) {
							if (element.getClientRects().length) contrastElements.push({ selector, element });
						}
					}
					const ratios = contrastElements.map(({ selector, element }) => {
						const style = getComputedStyle(element);
						const foreground = rgb(style.color)?.color || [0, 0, 0];
						const ratio = contrast(foreground, solidBackground(element));
						const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 19 && Number(style.fontWeight) >= 700);
						return { selector, text: element.textContent.trim(), ratio, required: large ? 3 : 4.5 };
					});
					return {
						fontChecks: [document.fonts.check('700 24px "Lilita One"'), document.fonts.check('600 24px "Fredoka"')],
						titleFont: getComputedStyle(document.querySelector("h1")).fontFamily,
						utilityLinks: Array.from(document.querySelectorAll(".utility a"), (element) => {
							const range = document.createRange();
							range.selectNodeContents(element);
							const text = range.getBoundingClientRect();
							const link = element.getBoundingClientRect();
							const style = getComputedStyle(element);
							const shadow = style.boxShadow;
							const borderBottom = parseFloat(style.borderBottomWidth);
							const shadowReach = Math.max(0, ...Array.from(shadow.matchAll(/(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px/g),
								(match) => Number(match[2]) + Number(match[3]) + Number(match[4])));
							return { text: element.textContent.trim(), textBox: { x: text.x, y: text.y, width: text.width, height: text.height },
								x: link.x, y: link.y, width: link.width, height: link.height, bottom: link.bottom, borderBottom, shadow, shadowReach,
								visualBottom: link.bottom + borderBottom + shadowReach };
						}),
						scrollWidth: document.documentElement.scrollWidth,
						clientWidth: document.documentElement.clientWidth,
						scrollHeight: document.documentElement.scrollHeight,
						clientHeight: document.documentElement.clientHeight,
						images: Array.from(document.images).filter((image) => Boolean(image.getAttribute("src")))
							.map((image) => ({ src: image.currentSrc || image.src, width: image.naturalWidth })),
						logoVisible: Boolean(document.querySelector("#logo") && !document.querySelector("#logo").hidden),
						mascotLoaded: Boolean(document.querySelector(".mast-mascot")?.complete && document.querySelector(".mast-mascot")?.naturalWidth > 0),
						styleRules: document.styleSheets[0]?.cssRules.length || 0,
						rowFontSize: parseFloat(getComputedStyle(document.querySelector(".board-table tbody td") || document.body).fontSize),
						rankBadgeRatios: Array.from(document.querySelectorAll(".rank-badge"), (element) => {
							const rect = element.getBoundingClientRect();
							return rect.width / rect.height;
						}),
						postcardStatsColumns: document.querySelector(".postcard-stats")
							? getComputedStyle(document.querySelector(".postcard-stats")).gridTemplateColumns.split(" ").length : null,
						stamps: Array.from(document.querySelectorAll(".stamp-label"), (element) => element.textContent.trim()),
						ratios
					};
				});
				const label = filename + " at " + width;
				assert.deepEqual(checks.fontChecks, [true, true], label + " local fonts did not load");
				assert.ok(checks.titleFont.replace(/^['"]/, "").startsWith("Lilita One"), label + " title does not use Lilita One");
				assert.ok(checks.scrollWidth <= checks.clientWidth, label + " has horizontal scroll");
				assert.ok(checks.images.every((image) => image.width > 0), label + " has an image that did not load: " + JSON.stringify(checks.images));
				assert.ok(checks.styleRules > 0, label + " stylesheet is empty");
				assert.ok(checks.rankBadgeRatios.every((ratio) => ratio >= 0.65 && ratio <= 1.5), label + " rank badges are not round");
				if (filename === "board.html") {
					assert.equal(checks.logoVisible, width !== 390, label + " has an unexpected logo state");
					assert.ok(checks.mascotLoaded, label + " static header mascot did not load");
				}
				if (filename === "board.html" && width === 1920) assert.ok(checks.rowFontSize >= 28,
					label + " row text is smaller than 28px: " + checks.rowFontSize);
				if (filename === "board.html" && width === 1920) {
					const points = await page.locator(".board-table tbody tr:first-child td:nth-child(3)").screenshot();
					const yellowPixels = await countPixelsNear(page, points, [255, 210, 63], 24);
					assert.ok(yellowPixels >= 60, label + " Points number has too few yellow pixels: " + yellowPixels);
					checks.pointsYellowPixels = yellowPixels;
				}
				if (filename === "shell.html") {
					const viewportShot = width >= 1280 ? await page.screenshot() : null;
					if (width >= 1280) assert.ok(checks.scrollHeight <= checks.clientHeight, label + " shell page has vertical scroll");
					if (width >= 1280 && visualEvidence) await fs.writeFile(path.join(visualEvidence, `links-${width}x${viewportHeight}.png`), viewportShot);
					for (const link of checks.utilityLinks) {
						if (link.height < 44) pillVisualFailures.push({ viewport: `${width}x${viewportHeight}`,
							text: link.text, reason: "pill shorter than 44px", height: link.height });
						if (width >= 1280) {
							const bottomBorderPixels = await countNavyRowPixels(page, viewportShot, link, -2);
							const shadowPixels = await countNavyRowPixels(page, viewportShot, link, 4);
							link.bottomBorderPixels = bottomBorderPixels;
							link.shadowPixels = shadowPixels;
							if (link.bottom > viewportHeight) pillVisualFailures.push({ viewport: `${width}x${viewportHeight}`,
								text: link.text, reason: "pill bounding box clipped", bottom: link.bottom, viewportBottom: viewportHeight });
							if (bottomBorderPixels < 6) pillVisualFailures.push({ viewport: `${width}x${viewportHeight}`,
								text: link.text, reason: "navy border pixels missing", bottomBorderPixels });
							if (shadowPixels < 6) pillVisualFailures.push({ viewport: `${width}x${viewportHeight}`,
								text: link.text, reason: "navy shadow pixels missing", shadowPixels });
							if (link.visualBottom > viewportHeight) pillVisualFailures.push({ viewport: `${width}x${viewportHeight}`,
								text: link.text, reason: "border or shadow clipped", bottom: link.bottom, borderBottom: link.borderBottom,
								shadow: link.shadow, shadowReach: link.shadowReach, visualBottom: link.visualBottom });
						}
						const text = await page.screenshot({ clip: link.textBox });
						const navyPixels = await countPixelsNear(page, text, [27, 43, 90], 40);
						const defaultBluePixels = await countPixelsNear(page, text, [0, 0, 238], 40);
						assert.ok(navyPixels > 0, label + " utility link text has no navy pixels: " + link.text);
						assert.equal(defaultBluePixels, 0, label + " utility link text uses default blue: " + link.text);
					}
					if (width >= 1280) console.log(`${width}x${viewportHeight} utility pills: ${JSON.stringify(checks.utilityLinks.map(({ text, y, height, bottom, borderBottom, shadow, shadowReach, visualBottom, bottomBorderPixels, shadowPixels }) => ({ text, y, height, bottom, borderBottom, shadow, shadowReach, visualBottom, bottomBorderPixels, shadowPixels })))}`);
				}
				if (filename === "postcard.html") {
					assert.equal(checks.postcardStatsColumns, 2, label + " stats are not in two columns");
					assert.equal(await page.locator(".stamp use").count(), 8, label + " eight route pictures");
					assert.equal(checks.stamps.length, 8, label + " does not show all eight stamps");
					assert.ok(checks.stamps.every((stamp) => ["Sealed", "Caught", "Missed"].includes(stamp)), label + " has an unlabeled stamp");
					if (width === 1920) {
						const score = await page.locator(".postcard-stats #postcard-points").screenshot();
						const yellowPixels = await countPixelsNear(page, score, [255, 210, 63], 24);
						assert.ok(yellowPixels >= 60, label + " postcard score has too few yellow pixels: " + yellowPixels);
						checks.scoreYellowPixels = yellowPixels;
					}
				}
				if (filename === "board.html") {
					// A day with ten guests: one screen holds the whole board, buttons included, and no heading breaks inside a word.
					checks.fullBoard = await page.evaluate(() => {
						const body = document.querySelector("#standings");
						const first = body.querySelector("tr");
						first.children[1].textContent = "Oystercatcher 888";
						while (body.children.length < 10) body.append(first.cloneNode(true));
						const lines = (element) => {
							const range = document.createRange();
							range.selectNodeContents(element);
							return new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top))).size;
						};
						const result = {
							brokenHeadings: Array.from(document.querySelectorAll(".board-table th"))
								.filter((heading) => !heading.textContent.includes(" ") && lines(heading) > 1).map((heading) => heading.textContent),
							below: document.documentElement.scrollHeight - document.documentElement.clientHeight,
							lastButton: Math.round(innerHeight - Math.max(...Array.from(document.querySelectorAll(".board .action"),
								(button) => button.getBoundingClientRect().bottom))),
							rowFontSize: parseFloat(getComputedStyle(body.querySelector("td:nth-child(2)")).fontSize),
							badgeRatios: Array.from(body.querySelectorAll(".rank-badge"), (badge) => badge.offsetWidth / badge.offsetHeight)
						};
						while (body.children.length > 1) body.lastElementChild.remove();
						return result;
					});
					assert.deepEqual(checks.fullBoard.brokenHeadings, [], label + " a heading breaks inside a word");
					assert.ok(checks.fullBoard.badgeRatios.every((ratio) => ratio >= 0.65 && ratio <= 1.5), label + " full board rank badges are not round");
					if (width >= 1280) {
						assert.ok(checks.fullBoard.below <= 0, `${label} a full board is ${checks.fullBoard.below}px taller than the screen`);
						assert.ok(checks.fullBoard.lastButton >= 16, `${label} the buttons end ${checks.fullBoard.lastButton}px from the bottom`);
					}
					if (width === 1920) assert.ok(checks.fullBoard.rowFontSize >= 28, label + " full board row text is smaller than 28px");
				}
				if (backdropPages.includes(filename)) {
					let clipY = page.viewportSize().height - 200;
					if (width === 390) {
						const headerSelector = filename === "board.html" ? ".mast"
							: filename === "postcard.html" ? ".postcard-header" : ".guide-page h1";
						const header = await page.locator(headerSelector).boundingBox();
						clipY = Math.ceil(header.y + header.height);
					}
					const backdropScreenshot = await page.screenshot({ clip: { x: 0, y: clipY, width: 200, height: 200 } });
					const backdrop = await backdropStats(page, backdropScreenshot);
					const labelTarget = width === 390 ? "phone backdrop" : "bottom-left backdrop";
					assert.ok(backdrop.meanColor.some((channel, index) => Math.abs(channel - [124, 211, 255][index]) > 12),
						label + " " + labelTarget + " mean color is too close to the flat sky: " + JSON.stringify(backdrop.meanColor));
					if (width !== 390) assert.ok(backdrop.luminanceDeviation > 4,
						label + " " + labelTarget + " luminance deviation is too low: " + backdrop.luminanceDeviation);
					checks.backdrop = { ...backdrop, sample: labelTarget };
				}
				if (filename === "board.html" && width === 390) {
					await page.emulateMedia({ forcedColors: "active" });
					const forcedColors = await page.evaluate(() => ({
						active: matchMedia("(forced-colors: active)").matches,
						bodyBackground: getComputedStyle(document.body).backgroundColor
					}));
					assert.equal(forcedColors.active, true, label + " forced-colors mode did not activate");
					assert.notEqual(forcedColors.bodyBackground, "rgb(124, 211, 255)",
						label + " forced-colors body background reverted to the sky color");
					checks.forcedColors = forcedColors;
				}
				for (const result of checks.ratios) assert.ok(result.ratio >= result.required,
					label + " contrast failed for " + result.selector + " " + JSON.stringify(result));
				report.cases.push({ page: filename, width, ...checks });
				await checkBases(page, label);
				if (filename === "booth-guide.html" && width === 390) {
					await page.setViewportSize({ width: 844, height: 390 });
					await checkBases(page, "booth-guide.html on a phone on its side");
				}
				await context.close();
			}
		}
		assert.ok(await fs.stat(path.join(release, "index.pck")).catch(() => null), "Run tools/package.ps1 before checking the real stage canvas.");
		stageServer = spawn("python", [path.join(release, "serve.py"), "--port", "8766"],
			{ windowsHide: true, stdio: "ignore" });
		let stageServerReady = false;
		for (const start = Date.now(); Date.now() - start < 30000 && !stageServerReady;) {
			if (stageServer.exitCode !== null) throw Error("Packaged stage server stopped with code " + stageServer.exitCode);
			try {
				const response = await fetch(stageOrigin + "/");
				stageServerReady = response.ok;
				await response.arrayBuffer();
			} catch {
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
		}
		assert.ok(stageServerReady, "Packaged stage server did not start");
		const stageContext = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: "block" });
		await stageContext.route("**/*", (route) => route.request().url().startsWith(stageOrigin + "/")
			? route.continue() : route.abort("internetdisconnected"));
		const stagePage = await stageContext.newPage();
		stagePage.on("pageerror", (error) => report.pageErrors.push({ page: "stage", width: 1280, error: error.message }));
		stagePage.on("console", (entry) => {
			if (entry.type() === "error") report.consoleErrors.push({ page: "stage", width: 1280, error: entry.text() });
		});
		await stagePage.goto(stageOrigin + "/");
		await stagePage.locator("#canvas").waitFor({ state: "visible", timeout: 30000 });
		await stagePage.waitForFunction(() => document.documentElement.dataset.lease === "active", null, { timeout: 10000 });
		await stagePage.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 10000 });
		const layout = await stagePage.locator("#canvas").evaluate(canvas => {
			const style = getComputedStyle(canvas.parentElement);
			return [style.borderRadius, style.boxShadow, getComputedStyle(canvas).borderRadius];
		});
		assert.deepEqual(layout, ["0px", "none", "0px"], "square full harbour");
		const titleCanvas = await stagePage.locator("#canvas").screenshot();
		const fill = await screenshotPixel(stagePage, titleCanvas, 80, 290);
		const border = await screenshotPixel(stagePage, titleCanvas, 200, 80);
		const shadow = await screenshotPixel(stagePage, titleCanvas, 200, 424);
		const creamPanel = await screenshotPixel(stagePage, titleCanvas, 1200, 225);
		const navyTextPixels = await countPixelsNear(stagePage, titleCanvas, [27, 43, 90], 36,
			{ x: 48, y: 130, width: 282, height: 145 });
		assert.ok(colorNear(fill, [255, 255, 255]), "title sticker fill pixel is not white: " + fill);
		assert.ok(colorNear(border, [27, 43, 90]), "title sticker border pixel is not navy: " + border);
		assert.ok(colorNear(shadow, [27, 43, 90]), "title sticker bottom shadow pixel is not navy: " + shadow);
		assert.ok(colorNear(creamPanel, [255, 246, 214]), "title cream panel pixel is incorrect: " + creamPanel);
		assert.ok(navyTextPixels > 20, "title area has too few navy text pixels: " + navyTextPixels);
		report.stageCanvas = { fill, border, shadow, creamPanel, navyTextPixels };
		const edgeFailures = [];
		for (const [width, height] of [[1920, 911], [1536, 730], [1440, 789], [1366, 625], [1280, 600], [844, 390], [390, 844]]) {
			await stagePage.setViewportSize({ width, height });
			await stagePage.waitForFunction(() => {
				const canvas = document.getElementById("canvas");
				return canvas.width === Math.round(canvas.getBoundingClientRect().width * Math.min(2, devicePixelRatio));
			}, null, { timeout: 5000 });
			await stagePage.waitForTimeout(400);
			for (const edge of await blackEdges(stagePage, await stagePage.screenshot())) edgeFailures.push(`${width}x${height} ${edge}`);
		}
		await stagePage.setViewportSize({ width: 1280, height: 720 });
		assert.deepEqual(edgeFailures, [], "no black line at an edge of the stage");
		await stagePage.evaluate(() => { document.querySelector("#initials").hidden = false; });
		for (const [width, height] of [[1280, 720], [1920, 1080], [390, 844]]) {
			await stagePage.setViewportSize({ width, height });
			await checkBases(stagePage, `initials bar ${width}x${height}`);
		}
		await stageContext.close();
		assert.deepEqual(report.externalRequests, [], "Unexpected requests to another host");
		assert.deepEqual(report.failedRequests, [], "Failed local requests");
		assert.deepEqual(report.consoleErrors, [], "Browser console errors");
		assert.deepEqual(report.pageErrors, [], "Browser page errors");
		report.pillVisualFailures = pillVisualFailures;
		console.log(JSON.stringify(report));
		assert.deepEqual(pillVisualFailures, [], "utility pills and their shadows fit in all measured viewports");
		assert.deepEqual(baseFailures, [], "the dark base of each button stays inside its box");
		assert.deepEqual(letterFailures, [], "a phone on its side is asked to leave the letters at their size");
	} finally {
		if (browser) await browser.close();
		if (server.exitCode === null && server.signalCode === null) {
			server.kill();
			await new Promise((resolve) => server.once("exit", resolve));
		}
		if (stageServer && stageServer.exitCode === null && stageServer.signalCode === null) {
			stageServer.kill();
			await new Promise((resolve) => stageServer.once("exit", resolve));
		}
	}
}

main().catch((error) => { console.error(error); process.exitCode = 1; });