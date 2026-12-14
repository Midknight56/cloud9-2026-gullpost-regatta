"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdir, writeFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const booth = path.join(__dirname,"..","dist","gullpost-0.1.1");
const evidence = path.join(booth,"..","evidence");
const origin = "http://127.0.0.1:8765";
const report = { passed: [], errors: [] };

async function main() {
	await mkdir(evidence,{ recursive: true });
	const server = spawn("python",[path.join(booth,"serve.py")],{ windowsHide:true, stdio:["ignore","pipe","pipe"] });
	let browser;
	try {
		await new Promise((resolve,reject) => {
			server.once("error",reject);
			server.once("exit",(code) => reject(Error("Server exited " + code)));
			server.stderr.once("data",(message) => reject(Error(String(message))));
			server.stdout.once("data",resolve);
		});
		browser = await chromium.launch({ channel:process.env.GULLPOST_CHANNEL || "chrome",args:["--enable-unsafe-swiftshader"] });
		report.browser = browser.version();
		const context = await browser.newContext({ serviceWorkers:"block",viewport:{ width:1280,height:775 } });
		await context.addInitScript(() => {
			Object.defineProperty(window,"BroadcastChannel",{ value:undefined,configurable:true });
			window.unhandledBoothPromises = [];
			window.addEventListener("unhandledrejection",(event) => window.unhandledBoothPromises.push(String(event.reason)));
		});
		const board = await context.newPage();
		const game = await context.newPage();
		for (const page of [board,game]) page.on("pageerror",(error) => report.errors.push(error.message));
		await board.goto(origin+"/board.html?operator=1");
		await game.goto(origin+"/");
		await game.bringToFront();
		await game.waitForFunction(() => document.documentElement.dataset.lease === "active");
		await game.clock.setFixedTime(new Date(2026,10,18,23,59,45));
		const today = await game.evaluate(() => JSON.parse(Gullpost.start(false)));
		assert.equal(today.day,"2026-11-18");
		await game.clock.setFixedTime(new Date(2026,10,18,23,59,49));
		const fakeEarly = await game.evaluate(async (id) => {
			await Gullpost.finish(id,800,8,8,8);
			return Gullpost.result(id);
		},today.run);
		assert.match(fakeEarly,/invalid run timing/);
		report.passed.push("Early finish rejected");

		await game.clock.setFixedTime(new Date(2026,10,18,23,59,49));
		const boundary = await game.evaluate(() => JSON.parse(Gullpost.start(false)));
		await game.clock.setFixedTime(new Date(2026,10,19,0,0,31));
		await game.waitForTimeout(1350);
		const firstSave = await game.evaluate(async (id) => {
			await Promise.all([Gullpost.finish(id,0,0,0,1),Gullpost.finish(id,0,0,0,1)]);
			const yesterday = await GullpostBoard.readBoard("2026-11-18");
			return { status:Gullpost.result(id),yesterday,today:await GullpostBoard.readBoard() };
		},boundary.run);
		assert.equal(firstSave.yesterday.length,1);
		assert.equal(firstSave.yesterday[0].points,0);
		assert.equal(firstSave.today.length,0);
		assert.match(firstSave.status,/Daily rank #1/);
		report.passed.push("Accepted zero ranks once on original booth day after midnight");

		const newDay = await game.evaluate(() => JSON.parse(Gullpost.start(false)));
		await game.clock.setFixedTime(new Date(2026,10,19,0,1,13));
		await game.waitForTimeout(1350);
		await game.evaluate(async (id) => await Gullpost.finish(id,800,8,8,8),newDay.run);
		await board.waitForFunction(() => document.querySelectorAll("tbody tr").length === 1);
		await board.reload();
		await board.waitForFunction(() => document.querySelectorAll("tbody tr").length === 1);
		report.passed.push("Board polls without BroadcastChannel and reloads committed score");

		for (const kind of ["quota","abort"]) {
			const failed = await game.evaluate(() => JSON.parse(Gullpost.start(false)));
			const next = new Date(await game.evaluate(() => Date.now())+42000);
			await game.clock.setFixedTime(next);
			await game.waitForTimeout(1350);
			const result = await game.evaluate(async ({id,kind}) => {
				const old = IDBObjectStore.prototype.add;
				IDBObjectStore.prototype.add = function (...args) {
					if (kind === "quota") throw new DOMException("quota fault injection","QuotaExceededError");
					const request = old.apply(this,args);
					this.transaction.abort();
					return request;
				};
				try {
					await Gullpost.finish(id,60,0,1,1);
				} finally {
					IDBObjectStore.prototype.add = old;
				}
				return { status:Gullpost.result(id),rows:await GullpostBoard.readBoard() };
			},{ id:failed.run,kind });
			assert.match(result.status,/Temporary score/);
			assert.equal(result.rows.length,1);
		}
		report.passed.push("Quota and aborted transaction fail visibly without partial score");

		await board.clock.setFixedTime(new Date(2026,10,18,23,59,59));
		await board.waitForFunction(() => document.getElementById("day").textContent === "2026-11-18");
		await board.evaluate(() => {
			// Force the click in the same task as the date change, before the next poll.
			const NativeDate = Date;
			window.Date = class extends NativeDate {
				constructor(...args) { super(...(args.length ? args : [2026,10,19,0,0,1])); }
			};
			try { document.getElementById("reset").click(); }
			finally { window.Date = NativeDate; }
		});
		assert.equal(await board.locator("#confirm").evaluate(d => d.open), false);
		await board.locator("#reset-note").waitFor({ state: "visible" });
		report.passed.push("Stale standings cannot open a reset on a new day");
		await board.locator("#reset").click();
		await board.clock.setFixedTime(new Date(2026,10,19,0,0,1));
		await board.getByRole("button",{ name:"Clear scores" }).click();
		await board.locator("#reset-note").waitFor({ state: "visible" });
		assert.match(await board.locator("#reset-note").textContent(),/day changed/);
		assert.equal(await board.evaluate(() => GullpostBoard.clearDay("2026-11-18")),false);
		assert.deepEqual(await board.evaluate(async () => [
			(await GullpostBoard.readBoard("2026-11-18")).length,
			(await GullpostBoard.readBoard("2026-11-19")).length
		]),[1,1]);
		report.passed.push("Reset across midnight keeps both days and asks for fresh confirmation");

		await board.locator("#reset").click();
		await board.getByRole("button",{ name:"Cancel" }).click();
		assert.equal(await board.locator("tbody tr").count(),1);
		await board.locator("#reset").click();
		await board.getByRole("button",{ name:"Clear scores" }).click();
		await board.waitForFunction(() => document.querySelectorAll("tbody tr").length === 0);
		report.passed.push("Reset requires confirmation");

		const blocked = await browser.newContext({ serviceWorkers:"block" });
		await blocked.addInitScript(() => {
			// WebStorm flagged initialization and timer callbacks that launch async storage reads.
			// Throw at database open to exercise those entry points and watch for unhandled rejection.
			Object.defineProperty(window,"indexedDB",{ get() {
				throw new DOMException("blocked profile","SecurityError");
			},configurable:true });
			window.unhandledBoothPromises = [];
			window.addEventListener("unhandledrejection",(event) => window.unhandledBoothPromises.push(String(event.reason)));
		});
		const fallbackBoard = await blocked.newPage();
		await fallbackBoard.goto(origin+"/board.html");
		await fallbackBoard.waitForFunction(() => document.getElementById("status").textContent.includes("score store is unavailable"));
		const temporary = await blocked.newPage();
		await temporary.goto(origin+"/");
		await temporary.waitForFunction(() => document.documentElement.dataset.lease === "temporary");
		await temporary.bringToFront();
		await temporary.keyboard.press("Space");
		await temporary.waitForFunction(() => Gullpost.state().phase === "cue");
		await fallbackBoard.bringToFront();
		await fallbackBoard.waitForTimeout(650);
		for (const page of [board,game,temporary,fallbackBoard]) {
			assert.deepEqual(await page.evaluate(() => window.unhandledBoothPromises),[]);
		}
		report.passed.push("Blocked storage keeps game playable and board polling shows recovery without unhandled rejections");
		await blocked.close();

		const channelFailure = await browser.newContext({ serviceWorkers:"block",viewport:{width:1280,height:720} });
		await channelFailure.addInitScript(() => {
			const RealChannel = window.BroadcastChannel;
			window.BroadcastChannel = class extends RealChannel {
				postMessage(value) {
					this.close();
					return super.postMessage(value);
				}
			};
		});
		const roster = await channelFailure.newPage();
		const sender = await channelFailure.newPage();
		for (const page of [roster,sender]) page.on("pageerror",(error) => report.errors.push(error.message));
		await roster.goto(origin+"/board.html");
		await sender.goto(origin+"/");
		await sender.bringToFront();
		await sender.waitForFunction(() => document.documentElement.dataset.lease === "active");
		await sender.clock.setFixedTime(new Date(2026,10,20,12,0,0));
		const wrote = await sender.evaluate(() => JSON.parse(Gullpost.start(false)));
		await sender.clock.setFixedTime(new Date(2026,10,20,12,0,42));
		await sender.waitForTimeout(1350);
		const stored = await sender.evaluate(async (id) => {
			await Gullpost.finish(id,800,8,8,8);
			return { status:Gullpost.result(id),rows:await GullpostBoard.readBoard() };
		},wrote.run);
		assert.equal(stored.rows.length,1);
		assert.match(stored.status,/Daily rank #1/);
		await roster.waitForFunction(() => document.querySelectorAll("tbody tr").length === 1);
		assert.equal(await roster.locator("#status").textContent(),"1 completed mail run today");
		report.passed.push("Closed BroadcastChannel preserves truthful saved rank, polling update and singular count");

		await roster.evaluate(() => new Promise((resolve,reject) => {
			const open = indexedDB.open("gullpost-regatta-scores");
			open.onerror = () => reject(open.error);
			open.onsuccess = () => {
				const db = open.result;
				const tx = db.transaction("runs","readwrite");
				const store = tx.objectStore("runs");
				const day = GullpostBoard.localDay();
				const scores = [[700,7,7],[660,6,7],[600,6,6],[560,5,6],[500,5,5],[460,4,5],[400,4,4],[360,3,4],[300,3,3]];
				for (const [index,[points,centered,caught]] of scores.entries()) {
					store.add({ game:"gullpost-regatta",version:GullpostBoard.VERSION,
						course:GullpostBoard.COURSE,day,id:"fixture/"+index,alias:"Sandpiper "+(101+index),
						finished:Date.now()+index+1,points,centered,caught });
				}
				tx.oncomplete = () => { db.close(); resolve(); };
				tx.onabort = () => { db.close(); reject(tx.error); };
			};
		}));
		await roster.waitForFunction(() => document.querySelectorAll("tbody tr").length === 10);
		let lastRow = await roster.locator("tbody tr").last().boundingBox();
		assert.ok(lastRow && lastRow.y+lastRow.height <= 720,"all 10 ranks fit at 1280×720");
		await roster.screenshot({path:path.join(evidence,"12-ten-row-layout-fixture.png")});
		await roster.setViewportSize({width:320,height:844});
		assert.ok(await roster.evaluate(() => (
			document.querySelector("thead th:last-child").getBoundingClientRect().right <= innerWidth
		)),"Caught column fits at 320 px");
		await roster.screenshot({path:path.join(evidence,"13-narrow-board-layout-fixture.png")});
		report.passed.push("All ten ranks fit a 720p display and Caught fits at 320 px");

		await roster.evaluate(() => new Promise((resolve,reject) => {
			const deletion = indexedDB.deleteDatabase("gullpost-regatta-scores");
			deletion.onsuccess = resolve;
			deletion.onerror = () => reject(deletion.error);
			deletion.onblocked = () => reject(Error("An open connection blocked disposable store reset."));
		}));
		await roster.waitForFunction(() => document.getElementById("status").textContent === "No completed mail runs today.");
		assert.deepEqual(await roster.evaluate(() => GullpostBoard.readBoard()),[]);
		report.passed.push("Board reopens after the disposable database connection is closed");
		await channelFailure.close();
		assert.deepEqual(report.errors,[]);
	} finally {
		await writeFile(path.join(evidence,"booth-faults.json"),JSON.stringify(report,null,2)+"\n");
		if (browser) await browser.close();
		server.kill();
	}
	console.log(JSON.stringify(report));
}

main().catch((error) => {
	console.error(error);
	process.exitCode=1;
});
