"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdir, readFile, writeFile } = require("node:fs/promises");
const { createHash } = require("node:crypto");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");
const retention = require("./retention.cjs");

const booth = path.join(__dirname,"..","dist","gullpost-0.5.0");
const evidence = path.join(booth,"..","evidence-0.5.0");
const origin = "http://127.0.0.1:8765";
const report = { passed: [], errors: [], external: [] };
const perfectStamps = "100,100,100,100,100,100,100,100";
const emptyStamps = "0,0,0,0,0,0,0,0";
const perfectDistance = 596.888;

async function offline(browser,options) {
	const profile = await browser.newContext({serviceWorkers:"block",...options});
	await profile.route("**/*",route=>{
		const url = route.request().url();
		if (url.startsWith(origin+"/")) {
			if (new URL(url).pathname === "/booth.json") {
				return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({
					name:"Cloud9 x JetBrains booth",accent:"#e3be7a",logo:"",scoreToBeat:null,siteUrl:"",pin:"4821"
				})});
			}
			return route.continue();
		}
		report.external.push(url);
		return route.abort("internetdisconnected");
	});
	return profile;
}

async function approveReset(board) {
	await board.locator("#pin").waitFor({state:"visible"});
	await board.locator("#pin-input").fill("4821");
	await board.locator("#pin-check").click();
	await board.locator("#confirm").waitFor({state:"visible"});
}

// A reload is the same tab, so it keeps the play seat. A copied tab is one more window, so it gets no seat while the first tab lives.
async function reloadedSeat(browser) {
	const profile = await offline(browser);
	const lease = async (page) => (await page.waitForFunction(()=>document.documentElement.dataset.lease)).jsonValue();
	const first = await profile.newPage();
	first.on("pageerror",error=>report.errors.push(error.message));
	await first.goto(origin+"/");
	assert.equal(await lease(first),"active");
	await first.reload();
	assert.equal(await lease(first),"active","A reload locked the player out of the game");
	const [copy] = await Promise.all([profile.waitForEvent("page"),first.evaluate(()=>{window.open(location.href);})]);
	copy.on("pageerror",error=>report.errors.push(error.message));
	assert.equal(await lease(copy),"spectator","A copied tab took the play seat");
	await profile.close();
	report.passed.push("A reload keeps the play seat, and a copied tab gets none");
}

// A fast guest presses before the browser has opened the score store. The turn starts by itself. A store that never answers
// keeps nobody out: that turn is played without a place on the board.
async function firstPress(browser) {
	for (const delay of [1200,null]) {
		const profile = await offline(browser);
		await profile.addInitScript((late) => {
			const open = IDBFactory.prototype.open;
			IDBFactory.prototype.open = function(...names) {
				// The engine keeps its own store. Only the score store is late here.
				if (names[0] !== "gullpost-regatta-scores") return open.apply(this,names);
				let real;
				const answer = { get result() { return real.result; }, get transaction() { return real.transaction; }, get error() { return real.error; } };
				if (late !== null) setTimeout(() => {
					real = open.apply(this,names);
					for (const kind of ["onupgradeneeded","onsuccess","onerror","onblocked"]) real[kind] = (event) => answer[kind]?.(event);
				},late);
				return answer;
			};
		},delay);
		const page = await profile.newPage();
		page.on("pageerror",error=>report.errors.push(error.message));
		await page.goto(origin+"/");
		await page.bringToFront();
		await page.waitForFunction(()=>Gullpost.state().phase === "attract",null,{timeout:25000});
		assert.equal(await page.evaluate(()=>document.documentElement.dataset.lease),undefined,"The seat was known before the press");
		await page.keyboard.press("Space");
		await page.waitForFunction(()=>Gullpost.state().phase === "cue",null,{timeout:6000});
		assert.equal(await page.evaluate(()=>document.documentElement.dataset.lease),delay === null ? undefined : "active");
		await profile.close();
	}
	report.passed.push("A press before the score store is open starts the turn, and a store that never answers keeps nobody out");
}

// The browser keeps a page that the guest leaves, for the Back button. That page sleeps. Safari lets every other page wait behind
// a store job of a sleeping page, so the page stops its open jobs, starts no new one, and goes on when it wakes.
async function sleepingPage(browser) {
	const profile = await offline(browser);
	await profile.addInitScript(() => {
		const begin = IDBDatabase.prototype.transaction;
		window.boothJobs = [];
		IDBDatabase.prototype.transaction = function(...names) {
			const work = begin.apply(this,names);
			if (this.name === "gullpost-regatta-scores") {
				const job = { asleep:window.boothAsleep === true,end:"" };
				window.boothJobs.push(job);
				for (const end of ["complete","abort"]) work.addEventListener(end,() => { job.end ||= end; });
			}
			return work;
		};
	});
	for (const address of ["/","/board.html"]) {
		const page = await profile.newPage();
		page.on("pageerror",error=>report.errors.push(error.message));
		await page.goto(origin+address);
		const ready = () => page.waitForFunction((game) => game ? document.documentElement.dataset.lease === "active"
			: document.getElementById("status").textContent === "No completed mail runs today.",address === "/");
		await ready();
		const slept = await page.evaluate(async () => {
			const first = window.boothJobs.length;
			window.boothRead = GullpostBoard.readBoard();
			while (window.boothJobs.length === first) await Promise.resolve();
			window.boothAsleep = true;
			window.dispatchEvent(new PageTransitionEvent("pagehide",{ persisted:true }));
			await new Promise((resolve) => setTimeout(resolve,1600));
			return { open:window.boothJobs[first].end,started:window.boothJobs.filter((job) => job.asleep).length };
		});
		assert.deepEqual(slept,{ open:"abort",started:0 },address+" keeps store jobs while the page sleeps");
		const woke = await page.evaluate(async () => {
			window.boothAsleep = false;
			window.dispatchEvent(new PageTransitionEvent("pageshow",{ persisted:true }));
			return window.boothRead;
		});
		assert.deepEqual(woke,[],address+" loses a read that the sleep stopped");
		await ready();
		await page.close();
	}

	// The guest leaves in the moment of the save. The score is on the board after the page wakes.
	const game = await profile.newPage();
	game.on("pageerror",error=>report.errors.push(error.message));
	await game.goto(origin+"/");
	await game.waitForFunction(() => document.documentElement.dataset.lease === "active");
	const run = await game.evaluate(() => JSON.parse(Gullpost.start(false)).run);
	await game.clock.setFixedTime(new Date(await game.evaluate(() => Date.now())+42000));
	await game.waitForTimeout(1350);
	const kept = await game.evaluate(async ({id,distance,stamps}) => {
		const first = window.boothJobs.length;
		const saving = Gullpost.finish(id,800,8,8,8,distance,stamps);
		while (window.boothJobs.length === first) await Promise.resolve();
		window.boothAsleep = true;
		window.dispatchEvent(new PageTransitionEvent("pagehide",{ persisted:true }));
		await new Promise((resolve) => setTimeout(resolve,400));
		const open = window.boothJobs[first].end;
		window.boothAsleep = false;
		window.dispatchEvent(new PageTransitionEvent("pageshow",{ persisted:true }));
		await saving;
		return { open,status:Gullpost.result(id),rows:(await GullpostBoard.readBoard()).length };
	},{id:run,distance:perfectDistance,stamps:perfectStamps});
	assert.equal(kept.open,"abort");
	assert.equal(kept.rows,1,"The sleep lost a score: "+kept.status);
	assert.match(kept.status,/Daily rank #1/);
	await profile.close();
	report.passed.push("A page that the browser keeps for the Back button holds no store job while it sleeps, and goes on when it wakes. A score that it was saving is saved then");
}

async function guestNavigation(context,game,board) {
	const guide = await context.newPage();
	try {
		for (const page of [game,board]) {
			assert.equal(await page.evaluate(() => "clearDay" in GullpostBoard),false);
			assert.equal(await page.locator("a[href*='operator']").count(),0);
			const href = await page.getByRole("link",{name:"Booth guide",exact:true}).evaluate(a=>a.href);
			assert.equal(href,origin+"/booth-guide.html");
		}
		await guide.goto(origin+"/booth-guide.html");
		assert.doesNotMatch(await guide.locator("body").innerText(),/operator|clear scores|reset today/i);
		assert.equal(await guide.locator("a[href*='operator']").count(),0);
		await guide.getByRole("link",{name:"Daily standings"}).click();
		assert.equal(guide.url(),origin+"/board.html");
		await guide.waitForFunction(()=>document.querySelectorAll("tbody tr").length===2);
		assert.equal(await guide.locator("#reset, #confirm").count(),0);
		assert.equal(await guide.evaluate(()=>"clearDay" in GullpostBoard),false);
	} finally {
		await guide.close();
	}
}

async function main() {
	if (os.freemem() < 8 * 1024 * 1024 * 1024) throw Error("Booth fault suite stopped: less than 8 GB of free memory.");
	await mkdir(evidence,{ recursive: true });
	report.releaseSha256 = createHash("sha256").update(await readFile(booth+"-offline.zip")).digest("hex");
	const server = spawn("python",[path.join(booth,"serve.py")],{ windowsHide:true, stdio:["ignore","pipe","pipe"] });
	let browser;
	try {
		await new Promise((resolve,reject) => {
			server.once("error",reject);
			server.once("exit",(code) => reject(Error("Server exited " + code)));
			server.stderr.once("data",(message) => reject(Error(String(message))));
			server.stdout.once("data",resolve);
		});
		browser = await chromium.launch({ channel:process.env.GULLPOST_CHANNEL || "chrome",args:["--enable-unsafe-swiftshader","--mute-audio"] });
		report.browser = browser.version();
		const context = await offline(browser,{viewport:{width:1280,height:775}});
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
		const fakeEarly = await game.evaluate(async ({id,distance,stamps}) => {
			await Gullpost.finish(id,800,8,8,8,distance,stamps);
			return Gullpost.result(id);
		},{id:today.run,distance:perfectDistance,stamps:perfectStamps});
		assert.match(fakeEarly,/invalid run timing/);
		report.passed.push("Early finish rejected");

		await game.clock.setFixedTime(new Date(2026,10,18,23,59,49));
		const boundary = await game.evaluate(() => JSON.parse(Gullpost.start(false)));
		await game.clock.setFixedTime(new Date(2026,10,19,0,0,31));
		await game.waitForTimeout(1350);
		const firstSave = await game.evaluate(async ({id,stamps}) => {
			await Promise.all([Gullpost.finish(id,0,0,0,1,4000,stamps),Gullpost.finish(id,0,0,0,1,4000,stamps)]);
			const yesterday = await GullpostBoard.readBoard("2026-11-18");
			return { status:Gullpost.result(id),yesterday,today:await GullpostBoard.readBoard() };
		},{id:boundary.run,stamps:emptyStamps});
		assert.equal(firstSave.yesterday.length,1);
		assert.equal(firstSave.yesterday[0].points,0);
		assert.equal(firstSave.today.length,0);
		assert.match(firstSave.status,/Daily rank #1/);
		report.passed.push("Accepted zero ranks once on original booth day after midnight");

		const newDay = await game.evaluate(() => JSON.parse(Gullpost.start(false)));
		await game.clock.setFixedTime(new Date(2026,10,19,0,1,13));
		await game.waitForTimeout(1350);
		await game.evaluate(async ({id,distance,stamps}) => await Gullpost.finish(id,800,8,8,8,distance,stamps),
			{id:newDay.run,distance:perfectDistance,stamps:perfectStamps});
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
					await Gullpost.finish(id,60,0,1,1,3000,"60,0,0,0,0,0,0,0");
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
		await approveReset(board);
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
		await approveReset(board);
		await board.getByRole("button",{ name:"Cancel" }).click();
		assert.equal(await board.locator("tbody tr").count(),1);
		await board.locator("#reset").click();
		await approveReset(board);
		await board.getByRole("button",{ name:"Clear scores" }).click();
		await board.waitForFunction(() => document.querySelectorAll("tbody tr").length === 0);
		report.passed.push("Reset requires confirmation");
		const stale = await game.evaluate(() => JSON.parse(Gullpost.start(false)));
		await game.clock.setFixedTime(new Date(await game.evaluate(() => Date.now())+42000));
		// Simulate an abandoned seat taken by another kiosk before finish.
		const transfer = await game.evaluate(async (id) => {
			await new Promise((resolve,reject) => {
				const open = indexedDB.open("gullpost-regatta-scores");
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const db = open.result;
					const tx = db.transaction("state","readwrite");
					tx.objectStore("state").put({token:"replacement",until:Date.now()+5500},"booth");
					tx.oncomplete = () => {db.close();resolve();};
					tx.onabort = () => {db.close();reject(tx.error);};
				};
			});
			await Gullpost.finish(id,800,8,8,8,596.888,"100,100,100,100,100,100,100,100");
			return {label:Gullpost.result(id),rows:await GullpostBoard.readBoard()};
		},stale.run);
		assert.match(transfer.label,/Temporary score/);
		assert.equal(transfer.rows.length,0);
		await game.waitForFunction(()=>document.documentElement.dataset.lease === "spectator",null,{timeout:3500});
		assert.equal(await game.evaluate(()=>JSON.parse(Gullpost.start(false)).spectator),true);
		await game.clock.setFixedTime(new Date(await game.evaluate(()=>Date.now())+5501));
		await game.waitForFunction(()=>document.documentElement.dataset.lease === "active",null,{timeout:3500});
		report.passed.push("A stale finish cannot write after seat transfer and an abandoned seat recovers");
		await reloadedSeat(browser);
		await firstPress(browser);
		await sleepingPage(browser);

		const blocked = await offline(browser);
		await retention.prepare(blocked,origin);
		const fallbackBoard = await blocked.newPage();
		fallbackBoard.on("pageerror",error=>report.errors.push(error.message));
		await fallbackBoard.goto(origin+"/board.html");
		await fallbackBoard.waitForFunction(() => document.getElementById("status").textContent.includes("score store is unavailable"));
		const temporary = await blocked.newPage();
		temporary.on("pageerror",error=>report.errors.push(error.message));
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
		report.retention = await retention.recover(blocked,temporary,fallbackBoard);
		report.passed.push("Both live pages independently retry unavailable storage and aborted midnight sweeps");
		await blocked.close();

		const channelFailure = await offline(browser,{viewport:{width:1280,height:720}});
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
		const stored = await sender.evaluate(async ({id,distance,stamps}) => {
			await Gullpost.finish(id,800,8,8,8,distance,stamps);
			return { status:Gullpost.result(id),rows:await GullpostBoard.readBoard() };
		},{id:wrote.run,distance:perfectDistance,stamps:perfectStamps});
		assert.equal(stored.rows.length,1);
		assert.match(stored.status,/Daily rank #1/);
		await roster.waitForFunction(() => document.querySelectorAll("tbody tr").length === 1);
		assert.equal(await roster.locator("#status").textContent(),"1 completed mail run today");
		report.passed.push("Closed BroadcastChannel preserves truthful saved rank, polling update and singular count");

		const equal = await sender.evaluate(() => JSON.parse(Gullpost.start(false)));
		await sender.clock.setFixedTime(new Date(2026,10,20,12,1,24));
		await sender.waitForTimeout(1350);
		const tie = await sender.evaluate(async ({id,distance,stamps}) => {
			await Gullpost.finish(id,800,8,8,8,distance,stamps);
			return (await GullpostBoard.readBoard()).map(row=>[row.rank,row.id]);
		},{id:equal.run,distance:perfectDistance,stamps:perfectStamps});
		assert.deepEqual(tie,[[1,wrote.run],[1,equal.run]]);
		await roster.waitForFunction(() => document.querySelectorAll("tbody tr").length === 2);
		await roster.screenshot({path:path.join(evidence,"12-tied-layout-fixture.png")});
		await guestNavigation(channelFailure,sender,roster);
		report.passed.push("Game and board links lead only to the guest guide and ordinary standings");
		report.passed.push("Equal results share rank one in completion order");
		const late = await channelFailure.newPage();
		let missing = 0;
		await late.route("**/postmark.svg",route=>{ missing++; return route.abort("failed"); });
		await late.goto(origin+"/board.html");
		await late.waitForFunction(()=>document.querySelectorAll("tbody tr").length === 2);
		assert.ok(missing>0);
		assert.deepEqual(await late.locator("tbody tr td:first-child").allTextContents(),["1","1"]);
		await late.close();
		report.passed.push("A second display joins late without the static seal");

		await roster.evaluate(() => new Promise((resolve,reject) => {
			const open = indexedDB.open("gullpost-regatta-scores");
			open.onerror = () => reject(open.error);
			open.onsuccess = () => {
				const db = open.result;
				const tx = db.transaction("runs","readwrite");
				const store = tx.objectStore("runs");
				const day = GullpostBoard.localDay();
				const scores = [[700,7,7],[660,6,7],[600,6,6],[560,5,6],[500,5,5],[460,4,5],[400,4,4],[360,3,4]];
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
		await roster.clock.setFixedTime(new Date(2026,11,3,23,59,59));
		await roster.waitForFunction(()=>document.querySelector("#day").textContent==="2026-12-03");
		assert.equal(await roster.evaluate(async()=>(await GullpostBoard.readBoard("2026-11-20")).length),10);
		await roster.clock.setFixedTime(new Date(2026,11,4,0,0,1));
		await roster.waitForFunction(async()=>document.querySelector("#day").textContent==="2026-12-04" &&
			(await GullpostBoard.readBoard("2026-11-20")).length===0,null,{timeout:8000});
		report.passed.push("Retention keeps day 13 and removes day 14");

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
		const unsupported = await offline(browser);
		await unsupported.addInitScript(() => {
			if (!sessionStorage.retry) {
				const get = HTMLCanvasElement.prototype.getContext;
				HTMLCanvasElement.prototype.getContext = function(type, ...args) {
					if (type.includes("webgl")) return null;
					return get.call(this,type,...args);
				};
				sessionStorage.retry = "1";
			}
			Object.defineProperty(window,"AudioContext",{value:undefined,configurable:true});
			Object.defineProperty(window,"webkitAudioContext",{value:undefined,configurable:true});
		});
		const retry = await unsupported.newPage();
		retry.on("pageerror",error=>report.errors.push(error.message));
		await retry.goto(origin+"/");
		await retry.locator("#recovery").waitFor({state:"visible",timeout:5000});
		await retry.getByRole("link",{name:"Retry"}).click();
		await retry.waitForFunction(()=>document.documentElement.dataset.lease === "active",null,{timeout:15000});
		await retry.locator("#canvas").focus();
		await retry.keyboard.press("Space");
		await retry.waitForFunction(()=>Gullpost.state().phase === "play",null,{timeout:4000});
		await retry.keyboard.press("Space");
		await retry.waitForFunction(()=>/sealed|catch|Overboard/.test(Gullpost.state().label),null,{timeout:1600});
		report.passed.push("Unsupported WebGL shows Retry and a recovered browser can play without AudioContext");
		await unsupported.close();
		assert.deepEqual(report.external,[]);
		assert.deepEqual(report.errors,[]);
	} finally {
		await writeFile(path.join(evidence,"booth-faults.json"),JSON.stringify(report,null,2)+"\n");
		if (browser) await browser.close();
		if (server.exitCode === null) {
			const stopped = new Promise((resolve) => server.once("exit",resolve));
			server.kill();
			await stopped;
		}
	}
	console.log("Offline booth cases passed:",report.passed.length,"errors:",report.errors.length,"outside requests:",report.external.length);
}

main().catch((error) => {
	console.error(error);
	process.exitCode=1;
});
