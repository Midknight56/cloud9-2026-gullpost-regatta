"use strict";

const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const repo = path.join(__dirname, "..");
const stage = path.join(repo, "dist", "stage");
const origin = "http://127.0.0.1:8765";
const matrixPath = path.join(__dirname, `.host-qr-matrix-${process.pid}.txt`);
const stopNames = ["Breakwater", "Old Lantern", "Sunward Shoal", "East Lock", "Salt Wharf", "Tern Channel", "Signal Point", "Outer Light"];
const dropTimes = [2000, 750, 2460, 950, 635, 3100, 2190, 2210];

// The two waits after a tap only wait for the next label. booth.cjs checks the speed of the game, so a busy PC may take its time here.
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
		await page.waitForFunction(() => !Gullpost.state().label.endsWith("Tap to drop"), null, { timeout: 5000 });
		await page.waitForFunction(() => /sealed|catch|Overboard|Too late/.test(Gullpost.state().label), null, { timeout: 5000 });
		if (process.env.GULLPOST_SHOTS && stop < 4) {
			await delay(160);
			await fs.mkdir(process.env.GULLPOST_SHOTS, { recursive: true });
			await page.screenshot({ path: path.join(process.env.GULLPOST_SHOTS, "landing-" + (stop + 1) + ".png") });
		}
	}
	await page.waitForFunction(() => Gullpost.state().phase === "results", null, { timeout: 6500 });
	await page.waitForFunction(() => /Daily rank/.test(Gullpost.state().label), null, { timeout: 2000 });
	return page.evaluate(() => Gullpost.state().run);
}

function turnState(page) {
	return page.evaluate(() => {
		const { phase, run } = Gullpost.state();
		return { phase, run };
	});
}

async function main() {
	if (os.freemem() < 8 * 1024 * 1024 * 1024) throw Error("Host browser test stopped: less than 8 GB of free memory.");
	if (!(await fs.access(path.join(stage, "index.wasm")).then(() => true, () => false))) {
		execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(repo, "tools", "stage.ps1")],
			{ cwd: repo, windowsHide: true, stdio: "inherit" });
	}
	const server = spawn("python", [path.join(stage, "serve.py")], { cwd: repo, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
	let browser;
	const report = { turns: [], pageErrors: [], consoleErrors: [], external: [] };
	let config = { name: "Test Booth", accent: "#ff8800", logo: "postmark.svg", scoreToBeat: 500, siteUrl: "", pin: "4821" };
	let configRequests = 0;
	try {
		await new Promise((resolve, reject) => {
			server.once("exit", (code) => reject(Error("Staged booth server stopped with code " + code)));
			server.once("error", reject);
			server.stdout.once("data", resolve);
			server.stderr.once("data", (data) => reject(Error(String(data))));
		});
		const servedConfig = await fetch(origin + "/booth.json");
		assert.equal(servedConfig.headers.get("content-type").split(";")[0], "application/json");
		assert.deepEqual(await servedConfig.json(), {
			name: "Cloud9 x JetBrains booth", accent: "#e3be7a", logo: "", scoreToBeat: null, siteUrl: "", pin: ""
		});
		// Game and board load their files at the same moment. The server must keep every call in line, not turn some away.
		const burst = await Promise.all(Array.from({ length: 100 }, () => new Promise((done) => {
			http.get(origin + "/booth.json", { agent: false }, (answer) => { answer.resume(); answer.on("end", () => done(answer.statusCode)); })
				.on("error", (error) => done(error.code));
		})));
		const refused = burst.filter((code) => code !== 200);
		assert.equal(refused.length, 0, refused.length + " of 100 calls at once got no answer: " + refused[0]);
		report.burst = burst.length;
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", headless: true,
			args: ["--enable-unsafe-swiftshader", "--mute-audio"] });
		report.browser = browser.version();
		const context = await browser.newContext({ viewport: { width: 1280, height: 775 }, serviceWorkers: "block" });
		await context.route("**/*", (route) => {
			const url = route.request().url();
			if (!url.startsWith(origin + "/")) {
				report.external.push(url);
				return route.abort("internetdisconnected");
			}
			if (new URL(url).pathname === "/booth.json") {
				configRequests += 1;
				return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(config) });
			}
			return route.continue();
		});
		context.on("page", (page) => {
			page.on("pageerror", (error) => report.pageErrors.push(error.message));
			page.on("console", (entry) => { if (entry.type() === "error") report.consoleErrors.push(entry.text()); });
		});
		const board = await context.newPage();
		await board.goto(origin + "/board.html");
		await board.waitForFunction(() => document.querySelector("#status")?.textContent !== "Reading the mail ledger…");
		await board.waitForFunction(() => document.querySelector("#booth-name")?.textContent === "Test Booth");
		assert.equal(await board.locator("#booth-name").textContent(), "Test Booth");
		assert.equal(await board.locator("#logo").isVisible(), true);
		assert.equal(await board.locator("#score-to-beat").textContent(), "Score to beat 500");
		assert.deepEqual((await board.locator(".board-table thead th").allTextContents()).map((text) => text.trim()),
			["Rank", "Guest", "Points", "Total miss", "Centered", "Caught"]);
		assert.match(await board.locator("#tie-rule").textContent(), /Ties are broken by total miss, the distance from the hatch added over eight drops\. Lower wins\./);
		assert.equal(await board.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--gold").trim()), "#ff8800");
		assert.equal(await board.locator("#reset").count(), 0);
		assert.equal(await board.locator("#pin").count(), 0);
		assert.equal(await board.locator("#confirm").count(), 0);
		const game = await context.newPage();
		await game.goto(origin + "/");
		await game.locator("#canvas").waitFor({ state: "visible", timeout: 30000 });
		await game.waitForFunction(() => document.documentElement.dataset.lease === "active", null, { timeout: 8000 });
		if (process.env.GULLPOST_SHOTS) {
			await fs.mkdir(process.env.GULLPOST_SHOTS, { recursive: true });
			await game.waitForTimeout(1200);
			await game.screenshot({ path: path.join(process.env.GULLPOST_SHOTS, "title.png") });
		}
		assert.equal(await game.evaluate(() => typeof Gullpost.config), "function");
		assert.equal(await game.evaluate(() => JSON.parse(Gullpost.config()).name), "Test Booth");
		assert.equal(await game.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--gold").trim()), "#ff8800");
		const initialConfigRequests = configRequests;
		config = { ...config, name: "Heartbeat Booth" };
		await game.bringToFront();
		await game.waitForFunction(() => JSON.parse(Gullpost.config()).name === "Heartbeat Booth", null, { timeout: 5000 });
		assert.ok(configRequests > initialConfigRequests, "claim heartbeat refetches booth.json");
		config = { ...config, name: "Test Booth" };
		await game.waitForFunction(() => JSON.parse(Gullpost.config()).name === "Test Booth", null, { timeout: 5000 });

		for (let index = 0; index < 3; index += 1) {
			if (index) await game.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 17000 });
			const run = await rankedTurn(game);
			const saved = await game.evaluate(async (id) => {
				const row = (await GullpostBoard.readBoard()).find((entry) => entry.id === id);
				return { row, alias: Gullpost.alias(id), status: Gullpost.result(id) };
			}, run);
			assert.ok(saved.row, "ranked turn was persisted");
			assert.equal(saved.alias, saved.row.alias);
			assert.match(saved.status, /Daily rank #\d+/);
			assert.equal(typeof saved.row.distance, "number");
			await board.waitForFunction((count) => document.querySelectorAll("tbody tr").length >= count, index + 1);
			assert.match(await board.locator("tbody tr").nth(index).locator("td").nth(3).textContent(), /^[\d,]+$/);
			if (index === 0) {
				const initials = game.locator("#initials");
				await initials.waitFor({ state: "visible", timeout: 2000 });
				if (process.env.GULLPOST_SHOTS) {
					await fs.mkdir(process.env.GULLPOST_SHOTS, { recursive: true });
					await game.screenshot({ path: path.join(process.env.GULLPOST_SHOTS, "results-initials.png") });
					await board.screenshot({ path: path.join(process.env.GULLPOST_SHOTS, "board.png") });
				}
				// The initials bar, the game picture (postcard, QR code, Next guest, reset countdown) are all on screen with no scrolling.
				for (const [width, height] of [[1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
					await game.setViewportSize({ width, height });
					await game.waitForTimeout(150);
					const fit = await game.evaluate(() => {
						const inside = (element) => {
							const box = element.getBoundingClientRect();
							return box.width > 0 && box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight && box.right <= innerWidth;
						};
						const bounds = document.querySelector("#canvas").getBoundingClientRect();
						const bar = document.getElementById("initials").getBoundingClientRect();
						// The results card starts at y 72 of the 720 unit canvas.
						return { fills: Math.abs(bounds.width - Math.min(innerWidth, innerHeight * 16 / 9)) < 1, scrolled: scrollY, initials: inside(document.getElementById("initials")), canvas: inside(document.getElementById("canvas")),
							barTop: bar.top, barHeight: bar.height, barBottom: bar.bottom, canvasTop: bounds.top, cardTop: bounds.top + 72 * bounds.height / 720 };
					});
					const { barTop, barHeight, barBottom, canvasTop, cardTop, ...basic } = fit;
					assert.deepEqual(basic, { fills: true, scrolled: 0, initials: true, canvas: true }, `initials bar and game fit at ${width}x${height}`);
					// The bar holds controls: 16 px under the top edge of the game picture, 44 px high, and clear of the results card.
					assert.ok(barTop >= 15.99 && barTop - canvasTop >= 15.99 && barTop - canvasTop <= 16.5, `initials bar is 16 px from the top at ${width}x${height}: ${barTop - canvasTop} under the picture, ${barTop} under the window`);
					assert.ok(barHeight >= 43.99 && barHeight <= 48.01, `initials bar is 44 to 48 px high at ${width}x${height}: ${barHeight}`);
					// The layout rule keeps 12 px between neighbours: at 1280x720 the card starts 72 px down, so the bar ends by 60 px.
					assert.ok(cardTop - barBottom >= 11.99, `initials bar keeps 12 px above the results card at ${width}x${height}: bar bottom ${barBottom}, card top ${cardTop}`);
					if (process.env.GULLPOST_SHOTS) await game.screenshot({ path: path.join(process.env.GULLPOST_SHOTS, `fit-${width}x${height}.png`) });
				}
				await game.setViewportSize({ width: 1280, height: 775 });
				const countdown = Number(await game.locator("#initials-countdown").textContent());
				assert.ok(countdown > 0 && countdown <= 10, "initials countdown begins at ten seconds or less");
				const initialsInput = initials.locator("input");
				await initialsInput.fill("");
				await initialsInput.pressSequentially("a1b2c");
				assert.equal(await initialsInput.inputValue(), "ABC");
				const beforeKeys = await game.evaluate(() => Gullpost.state());
				for (const key of ["1", "Space"]) await initialsInput.press(key);
				assert.deepEqual(await turnState(game), { phase: "results", run: beforeKeys.run }, "keys in the initials box never reach the game");
				assert.equal(await initials.isVisible(), true, "Space in the initials box leaves the bar open");
				await initialsInput.press("Enter");
				await initials.waitFor({ state: "hidden", timeout: 1000 });
				assert.equal(await game.evaluate(() => document.activeElement.id), "canvas", "saving initials restores game keyboard focus");
				await game.waitForTimeout(400);
				assert.deepEqual(await turnState(game), { phase: "results", run: beforeKeys.run }, "the Enter that saves the initials does not start a new turn");
				await board.waitForFunction((id) => GullpostBoard.readBoard().then((rows) => rows.find((row) => row.id === id)?.alias === "ABC"), run);
				assert.equal(await game.evaluate((id) => Gullpost.alias(id), run), "ABC");
				const postcardData = await game.evaluate((id) => {
					const row = GullpostBoard.readBoard().then((rows) => rows.find((entry) => entry.id === id));
					return row.then((savedRow) => {
						const card = { day: savedRow.day, alias: savedRow.alias, points: savedRow.points, centered: savedRow.centered,
							caught: savedRow.caught, distance: savedRow.distance, stamps: savedRow.stamps };
						return { card, url: GullpostLogic.postcardUrl(JSON.parse(Gullpost.config()), location.origin, card), qr: JSON.parse(Gullpost.qr(id)) };
					});
				}, run);
				assert.ok(postcardData.qr.rows.length > 0);
				await fs.writeFile(matrixPath, postcardData.qr.rows.join("\n"), { encoding: "ascii", flag: "wx" });
				const decoded = execFileSync("python", ["-I", path.join(repo, "tests", "qr_decode_check.py"), matrixPath, postcardData.url],
					{ cwd: repo, encoding: "utf8", windowsHide: true }).trim();
				assert.equal(decoded, "OK", "the game QR decodes to its postcard link");
				const postcard = await context.newPage();
				await postcard.goto(postcardData.url);
				if (process.env.GULLPOST_SHOTS) await postcard.screenshot({ path: path.join(process.env.GULLPOST_SHOTS, "postcard-page.png"), fullPage: true });
				assert.equal(await postcard.locator("#postcard-name").textContent(), "Test Booth");
				assert.equal(await postcard.locator("#postcard-alias").textContent(), "ABC");
				assert.equal(await postcard.locator("#postcard-points").textContent(), String(saved.row.points));
				assert.equal(await postcard.locator("#postcard-centered").textContent(), String(saved.row.centered));
				assert.equal(await postcard.locator("#postcard-caught").textContent(), String(saved.row.caught));
				assert.equal(await postcard.locator("#postcard-precision").textContent(), Math.round(saved.row.distance).toLocaleString("en"));
				assert.equal(await postcard.locator(".stamp").count(), 8);
				assert.deepEqual(await postcard.locator(".stamp-ferry").allTextContents(), stopNames);
				assert.equal(await postcard.getByRole("link", { name: "Play Gullpost Regatta" }).count(), 1);
				await postcard.goto(origin + "/postcard.html");
				assert.equal(await postcard.locator("body").innerText(), "This postcard link is not valid.");
				report.postcard = { url: postcardData.url, points: saved.row.points, centered: saved.row.centered,
					caught: saved.row.caught, precision: Math.round(saved.row.distance).toLocaleString("en") };
				await postcard.close();
				await game.bringToFront();
			} else if (index === 1) {
				const initials = game.locator("#initials");
				await initials.waitFor({ state: "visible", timeout: 2000 });
				const randomAlias = await game.evaluate((id) => Gullpost.alias(id), run);
				await initials.waitFor({ state: "hidden", timeout: 7000 });
				assert.equal(await game.evaluate((id) => Gullpost.alias(id), run), randomAlias, "timed out initials keep the random alias");
			} else if (index === 2) {
				const initials = game.locator("#initials");
				await initials.waitFor({ state: "visible", timeout: 2000 });
				const randomAlias = await game.evaluate((id) => Gullpost.alias(id), run);
				await initials.locator("input").focus();
				for (let press = 0; press < 2; press += 1) await game.keyboard.press("Tab");
				assert.equal(await game.evaluate(() => document.activeElement.id), "initials-skip", "Tab reaches Skip");
				await game.keyboard.press("Enter");
				await initials.waitFor({ state: "hidden", timeout: 1000 });
				await game.waitForTimeout(400);
				assert.deepEqual(await turnState(game), { phase: "results", run }, "the Enter that skips does not start a new turn");
				assert.equal(await game.evaluate(() => document.activeElement.id), "canvas", "skipping initials restores game keyboard focus");
				assert.equal(await game.evaluate((id) => Gullpost.alias(id), run), randomAlias, "skipping initials keeps the random alias");
			}
			report.turns.push({ run, points: saved.row.points, distance: saved.row.distance, alias: saved.alias });
		}
		await game.waitForFunction(() => Gullpost.state().phase === "attract", null, { timeout: 17000 });
		const configuredResult = await game.evaluate(async () => {
			const realNow = Date.now;
			let virtualNow = realNow();
			Date.now = () => virtualNow;
			let db;
			try {
				const run = JSON.parse(Gullpost.start(false)).run;
				virtualNow += 41000;
				const open = indexedDB.open("gullpost-regatta-scores");
				db = await new Promise((resolve, reject) => { open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error); });
				const tx = db.transaction("state", "readwrite");
				const request = tx.objectStore("state").get("booth");
				request.onsuccess = () => {
					const lease = request.result;
					lease.until = Date.now() + 5500;
					tx.objectStore("state").put(lease, "booth");
				};
				await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
				await Gullpost.finish(run, 0, 0, 0, 8, 4000, "0,0,0,0,0,0,0,0");
				return Gullpost.result(run);
			} finally {
				if (db) db.close();
				Date.now = realNow;
			}
		});
		assert.match(configuredResult, /Score to beat 500/);

		const tieAliases = await board.evaluate(async () => {
			const open = indexedDB.open("gullpost-regatta-scores");
			const db = await new Promise((resolve, reject) => { open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error); });
			const tx = db.transaction("runs", "readwrite");
			const day = GullpostBoard.localDay();
			const rows = [
				{ id: "host-tie-far", alias: "Far Tie", distance: 3 },
				{ id: "host-tie-near-a", alias: "Near Tie A", distance: 1 },
				{ id: "host-tie-near-b", alias: "Near Tie B", distance: 1 }
				].map((row) => ({ ...row, game: "gullpost-regatta", version: GullpostBoard.VERSION, course: GullpostBoard.COURSE,
					day, finished: Date.now(), points: 760, centered: 7, caught: 8, accepted: 8, stamps: [100,100,100,100,100,100,100,60] }));
			rows.forEach((row) => tx.objectStore("runs").put(row));
			await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
			db.close();
			return rows.map((row) => row.alias);
		});
		await board.waitForFunction((aliases) => {
			const names = [...document.querySelectorAll("#standings tr td:nth-child(2)")].map((cell) => cell.textContent);
			return aliases.every((alias) => names.includes(alias));
		}, tieAliases);
		const tieOrder = await board.evaluate(() => GullpostBoard.readBoard().then((rows) => rows.filter((row) => row.id.startsWith("host-tie-"))));
		assert.deepEqual(tieOrder.map((row) => row.alias), ["Near Tie A", "Near Tie B", "Far Tie"]);
		assert.equal(tieOrder[0].rank, tieOrder[1].rank);
		assert.ok(tieOrder[2].rank > tieOrder[1].rank);
		report.tieOrder = tieOrder.map((row) => ({ alias: row.alias, distance: row.distance, rank: row.rank }));

		const staff = await context.newPage();
		const boothDay = await board.locator("#day").textContent();
		if (staff.clock?.install) await staff.clock.install({ time: new Date(boothDay + "T12:00:00") });
		await staff.goto(origin + "/board.html?operator=1");
		await staff.waitForFunction(() => JSON.parse(Gullpost.config()).pin === "4821");
		await staff.locator("#reset").click();
		const pinDialog = staff.locator("#pin");
		await pinDialog.waitFor({ state: "visible" });
		const pinInput = pinDialog.locator("input");
		const checkPin = pinDialog.getByRole("button", { name: "Check" });
		for (let attempt = 0; attempt < 2; attempt += 1) {
			await pinInput.fill("0000");
			await checkPin.click();
			assert.equal(await staff.locator("#pin-note").textContent(), "That PIN is not right.");
		}
		await pinInput.fill("0000");
		await checkPin.click();
		assert.equal(await staff.locator("#pin-note").textContent(), "Too many tries. Wait 30 seconds.");
		await pinInput.fill("4821");
		await checkPin.click();
		assert.equal(await staff.locator("#pin").isVisible(), true, "the right PIN is refused during the lock");
		assert.equal(await staff.locator("#pin-note").textContent(), "Too many tries. Wait 30 seconds.");
		if (staff.clock?.fastForward) await staff.clock.fastForward(30000);
		else await delay(30000);
		await pinInput.fill("4821");
		await checkPin.click();
		await staff.locator("#confirm").waitFor({ state: "visible" });
		await staff.locator("#confirm").getByRole("button", { name: "Clear scores" }).click();
		await board.waitForFunction(() => document.querySelectorAll("#standings tr").length === 0);
		assert.equal(await staff.evaluate(() => "clearDay" in GullpostBoard), true);
		assert.equal(await board.evaluate(() => "clearDay" in GullpostBoard), false);
		const noPin = await context.newPage();
		config = { ...config, pin: "" };
		await noPin.goto(origin + "/board.html?operator=1");
		await noPin.waitForFunction(() => JSON.parse(Gullpost.config()).pin === "");
		await noPin.locator("#reset").click();
		assert.equal(await noPin.locator("#pin-note").textContent(), "Set a staff PIN in booth.json to reset the board.");
		await noPin.locator("#pin-input").fill("4821");
		await noPin.locator("#pin-check").click();
		assert.equal(await noPin.locator("#pin-note").textContent(), "Set a staff PIN in booth.json to reset the board.");

		assert.deepEqual(report.external, []);
		assert.deepEqual(report.pageErrors, []);
		assert.deepEqual(report.consoleErrors, []);
	} finally {
		if (browser) await browser.close();
		if (server.exitCode === null) {
			const stopped = new Promise((resolve) => server.once("exit", resolve));
			server.kill();
			await stopped;
		}
		await fs.rm(matrixPath, { force: true });
	}
	console.log(JSON.stringify(report));
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});