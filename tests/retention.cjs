"use strict";

const assert = require("node:assert/strict");

// Read the database itself. Calling a cleanup function, or checking only
// today's visible rows, would hide a missed sweep.
function records(seed) {
	return new Promise((resolve,reject) => {
		const open = indexedDB.open("gullpost-regatta-scores");
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction("runs",seed ? "readwrite" : "readonly");
			const store = tx.objectStore("runs");
			if (seed) {
				for (const [id,day] of [["stale",19],["edge",20],["older-version",20],["keep",21],["foreign",19]]) {
					store.put({ id, day:"2026-11-"+day, game:id==="foreign" ? "other" : "gullpost-regatta",
						version:id==="older-version" ? "0.2.0" : GullpostBoard.VERSION, course:GullpostBoard.COURSE,
						alias:"Tern 101",finished:Date.now(),points:100,centered:1,caught:1 });
				}
			}
			const keys = store.getAllKeys();
			tx.oncomplete = () => { db.close(); resolve(keys.result); };
			tx.onabort = () => { db.close(); reject(tx.error); };
		};
	});
}

async function prepare(profile,origin) {
	await profile.clock.setFixedTime(new Date(2026,11,3,23,59,59));
	const setup = await profile.newPage();
	await setup.goto(origin+"/board.html");
	await setup.waitForFunction(() => document.querySelector("#day").textContent==="2026-12-03");
	assert.equal((await setup.evaluate(records,true)).length,5);
	await setup.close();
	// Start both real pages with an inaccessible store. Later abort complete
	// sweep transactions at midnight, even though normal reads still work.
	await profile.addInitScript(() => {
		const db = window.indexedDB;
		const probe = window.retentionProbe = { blocked:true, failSweep:false, commits:0, aborts:0 };
		Object.defineProperty(window,"indexedDB",{ get() {
			if (probe.blocked) throw new DOMException("blocked profile","SecurityError");
			return db;
		},configurable:true });
		const read = IDBIndex.prototype.getAllKeys;
		IDBIndex.prototype.getAllKeys = function(...args) {
			const keys = read.apply(this,args);
			if (this.name === "expiry") {
				const tx = this.objectStore.transaction;
				tx.addEventListener("complete",() => { probe.commits++; });
				tx.addEventListener("abort",() => { probe.aborts++; });
				if (probe.failSweep) this.objectStore.count().onsuccess = () => tx.abort();
			}
			return keys;
		};
		window.unhandledBoothPromises = [];
		window.addEventListener("unhandledrejection",event => window.unhandledBoothPromises.push(String(event.reason)));
	});
}

async function recover(profile,game,board) {
	const windows = { game,board };
	const result = { beforeMidnight:{}, afterMidnight:{} };
	const day13 = ["edge","foreign","keep","older-version"];
	const day14 = ["foreign","keep"];
	for (const [key,page] of Object.entries(windows)) {
		if (page===board) await game.evaluate(records,true);
		await page.evaluate(() => { window.retentionProbe.blocked=false; });
		await page.waitForFunction(() => window.retentionProbe.commits===1,null,{timeout:8000});
		result.beforeMidnight[key] = await page.evaluate(records,false);
		assert.deepEqual(result.beforeMidnight[key],day13);
		await page.evaluate(() => { window.retentionProbe.failSweep=true; });
	}
	await profile.clock.setFixedTime(new Date(2026,11,4,0,0,1));
	for (const page of Object.values(windows)) {
		await page.waitForFunction(() => window.retentionProbe.aborts>0,null,{timeout:8000});
		assert.deepEqual(await page.evaluate(records,false),day13);
	}
	// Restore one page at a time. Reseed before allowing the other page
	// to recover so it cannot pass just because the first did the work.
	for (const [key,page] of Object.entries(windows)) {
		if (page===board) await game.evaluate(records,true);
		await page.evaluate(() => { window.retentionProbe.failSweep=false; });
		await page.waitForFunction(() => window.retentionProbe.commits===2,null,{timeout:8000});
		const remaining = await page.evaluate(records,false);
		assert.deepEqual(remaining,day14);
		result.afterMidnight[key] = { remaining, ...await page.evaluate(() => window.retentionProbe) };
	}
	await board.waitForTimeout(1600);
	for (const page of Object.values(windows)) {
		assert.equal(await page.evaluate(() => window.retentionProbe.commits),2);
		assert.deepEqual(await page.evaluate(() => window.unhandledBoothPromises),[]);
	}
	return result;
}

module.exports = { prepare,recover };
