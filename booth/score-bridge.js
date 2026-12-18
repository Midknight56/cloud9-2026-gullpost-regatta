(() => {
	"use strict";
	const VERSION = "0.3.1";
	const COURSE = "G01";
	const GAME = "gullpost-regatta";
	const SCHEMA = 1;
	const DB = GAME + "-scores";
	const DB_REVISION = 2;
	const LEASE_TTL = 5500;
	const RETENTION_DAYS = 14;
	const sessionToken = crypto.randomUUID();
	const birds = ["Tern", "Gull", "Petrel", "Skua", "Puffin", "Heron"];
	const activeRuns = new Map();
	const resultMessages = new Map();
	let openPromise;
	let maintainedDay;
	let maintaining = false;
	let notify;
	let callback;
	let lease = "pending";
	let latestState = {};
	try {
		notify = new BroadcastChannel(GAME + "-board");
	} catch {
		// Polling handles updates when BroadcastChannel is unavailable.
	}

	function localDay(time = new Date()) {
		const pad = (value) => String(value).padStart(2, "0");
		return time.getFullYear() + "-" + pad(time.getMonth() + 1) + "-" + pad(time.getDate());
	}

	function request(work) {
		return new Promise((resolve, reject) => {
			work.onsuccess = () => resolve(work.result);
			work.onerror = () => reject(work.error);
		});
	}

	function database() {
		if (!openPromise) {
			const attempt = new Promise((resolve, reject) => {
				if (!globalThis.indexedDB) {
					reject(Error("Score storage is unavailable"));
					return;
				}
				const open = indexedDB.open(DB, DB_REVISION);
				let blocked = false;
				open.onupgradeneeded = (event) => {
					if (blocked) {
						open.transaction.abort();
						return;
					}
					const runs = event.oldVersion === 0
						? open.result.createObjectStore("runs", { keyPath: "id" })
						: open.transaction.objectStore("runs");
					if (event.oldVersion === 0) open.result.createObjectStore("state");
					runs.createIndex("daily", ["game", "version", "course", "day"]);
					runs.createIndex("expiry", ["game", "day"]);
				};
				open.onsuccess = () => {
					const db = open.result;
					if (blocked) {
						db.close();
						return;
					}
					db.onversionchange = () => {
						clearCache();
						db.close();
					};
					db.onclose = clearCache;
					resolve(db);
				};
				open.onerror = () => reject(open.error);
				open.onblocked = () => {
					blocked = true;
					reject(Error("Score storage is blocked"));
				};
			});
			const clearCache = () => {
				if (openPromise === attempt) {
					openPromise = undefined;
					maintainedDay = undefined;
				}
			};
			openPromise = attempt;
			attempt.catch(clearCache);
		}
		return openPromise;
	}

	async function transact(tables, mode, change) {
		const db = await database();
		return new Promise((resolve, reject) => {
			const tx = db.transaction(tables, mode);
			let value;
			let failure;
			tx.oncomplete = () => resolve(value);
			tx.onabort = () => reject(failure || tx.error || Error("Score transaction aborted"));
			Promise.resolve().then(() => change(tx)).then((result) => { value = result; }).catch((error) => {
				failure = error;
				tx.abort();
			});
		});
	}

	async function claim() {
		void maintain();
		const now = Date.now();
		const prior = lease;
		try {
			const owned = await transact("state", "readwrite", async (tx) => {
				const state = tx.objectStore("state");
				const entry = await request(state.get("booth"));
				if (entry && entry.token !== sessionToken && entry.until > now) return false;
				state.put({ token: sessionToken, until: now + LEASE_TTL }, "booth");
				return true;
			});
			lease = owned ? "active" : "spectator";
		} catch {
			lease = "temporary";
		}
		if (prior === "active" && lease !== "active") callback?.("lease");
		document.documentElement.dataset.lease = lease;
		document.dispatchEvent(new CustomEvent("gullpost:lease", { detail: lease }));
		return lease;
	}

	async function relinquish() {
		if (lease !== "active") return;
		try {
			await transact("state", "readwrite", async (tx) => {
				const state = tx.objectStore("state");
				const entry = await request(state.get("booth"));
				if (entry?.token === sessionToken) state.delete("booth");
			});
		} catch {
			// A stale lease expires automatically.
		}
	}

	function idFor(day) {
		return [GAME, VERSION, COURSE, day, crypto.randomUUID()].join("/");
	}

	function start(practice) {
		if (lease === "pending" || lease === "spectator") return JSON.stringify({ spectator: true });
		activeRuns.clear();
		resultMessages.clear();
		const day = localDay();
		const alias = birds[crypto.getRandomValues(new Uint32Array(1))[0] % birds.length] +
			" " + String(1 + crypto.getRandomValues(new Uint32Array(1))[0] % 999).padStart(3, "0");
		const run = idFor(day);
		if (!practice && lease === "active") activeRuns.set(run, { alias, day, created: Date.now() });
		return JSON.stringify({ alias, day, run: activeRuns.has(run) ? run : "" });
	}

	function validScore(points, centered, caught, accepted) {
		return [points, centered, caught, accepted].every(Number.isInteger) &&
			centered >= 0 && centered <= caught && caught <= accepted && accepted >= 1 && accepted <= 8 &&
			points === centered * 100 + (caught - centered) * 60;
	}

	function announce(day) {
		try {
			notify?.postMessage({ version: SCHEMA, day });
		} catch {
			// The transaction already committed. The board also polls for changes.
		}
	}

	async function finish(id, points, centered, caught, accepted) {
		const ticket = activeRuns.get(id);
		if (!ticket || !validScore(points, centered, caught, accepted)) return;
		activeRuns.delete(id);
		const finishTime = Date.now();
		const elapsed = finishTime - ticket.created;
		if (elapsed < 40000 || elapsed > 60000) {
			resultMessages.set(id, "Temporary score · invalid run timing");
			return;
		}
		const row = { game: GAME, version: VERSION, course: COURSE, day: ticket.day, id,
			alias: ticket.alias, finished: finishTime, points, centered, caught };
		try {
			await transact(["state", "runs"], "readwrite", async (tx) => {
				const holder = await request(tx.objectStore("state").get("booth"));
				if (holder?.token !== sessionToken || holder.until < Date.now()) throw Error("Booth lease expired");
				tx.objectStore("runs").add(row);
			});
		} catch {
			resultMessages.set(id, "Temporary score · board write failed");
			return;
		}
		announce(row.day);
		try {
			const standings = await readBoard(row.day);
			const placement = standings.find((record) => record.id === id);
			const above = standings.filter((record) => record.points > points).at(-1);
			const detail = above ? " · Score to beat " + above.points : " · Daily best";
			resultMessages.set(id, "Daily rank #" + placement.rank + detail);
		} catch {
			resultMessages.set(id, "Saved · check the daily board");
		}
	}

	function rank(rows) {
		let lastPoints = Number.NaN;
		let lastRank = 0;
		return [...rows].sort((a, b) => b.points - a.points || a.finished - b.finished ||
			a.id.localeCompare(b.id)).map((row, index) => {
			if (row.points !== lastPoints) {
				lastRank = index + 1;
				lastPoints = row.points;
			}
			return { ...row, rank: lastRank };
		});
	}

	async function readBoard(day = localDay()) {
		const key = [GAME, VERSION, COURSE, day];
		const rows = await transact("runs", "readonly",
			(tx) => request(tx.objectStore("runs").index("daily").getAll(key)));
		return rank(rows);
	}

	async function clearDay(day) {
		const cleared = await transact("runs", "readwrite", async (tx) => {
			const store = tx.objectStore("runs");
			const ids = await request(store.index("daily").getAllKeys([GAME, VERSION, COURSE, day]));
			if (day !== localDay()) return false;
			for (const id of ids) store.delete(id);
			return true;
		});
		if (cleared) announce(day);
		return cleared;
	}

	// Both the seat heartbeat and the board poll check the local calendar.
	// Only a committed sweep counts. A blocked open or aborted transaction
	// leaves the next poll free to retry without stopping play or reads.
	async function maintain() {
		const cutoff = new Date();
		const day = localDay(cutoff);
		if (maintaining || maintainedDay === day) return;
		maintaining = true;
		try {
			cutoff.setDate(cutoff.getDate() - RETENTION_DAYS);
			await transact("runs", "readwrite", async (tx) => {
				const store = tx.objectStore("runs");
				const range = IDBKeyRange.bound([GAME,""],[GAME,localDay(cutoff)]);
				const ids = await request(store.index("expiry").getAllKeys(range));
				for (const id of ids) store.delete(id);
			});
			maintainedDay = day;
		} catch {
			// Retain the last successful day. Storage may return without a reload.
		} finally {
			maintaining = false;
		}
	}

	function update(payload) {
		try {
			const decoded = JSON.parse(payload);
			latestState = {
				phase: String(decoded.phase), panel: String(decoded.panel), label: String(decoded.label).slice(0, 220),
				audio: decoded.audio === true, music: decoded.music === true,
				motion: decoded.motion === true, contrast: decoded.contrast === true,
				difficulty: decoded.difficulty === "booth" ? "booth" : "pro"
			};
			document.dispatchEvent(new CustomEvent("gullpost:state", { detail: latestState }));
		} catch {
			// A mismatched game cannot put arbitrary state in the host page.
		}
	}

	function register(receiver) {
		callback = receiver;
		window.addEventListener("blur", () => callback("blur"));
		window.addEventListener("focus", () => callback("focus"));
		document.addEventListener("visibilitychange", () => {
			if (!document.hidden) void maintain();
			callback(document.hidden ? "blur" : "focus");
		});
		window.addEventListener("pagehide", relinquish);
		window.addEventListener("pageshow", claim);
		claim();
		setInterval(claim, 1250);
	}

	function board() {
		document.dispatchEvent(new CustomEvent("gullpost:board"));
	}

	function subscribe(listener) {
		if (notify) notify.addEventListener("message", (event) => {
			if (event.data?.version === SCHEMA) listener();
		});
	}

	window.Gullpost = Object.freeze({
		schema: SCHEMA, register, start, finish, update, board,
		result: (id) => resultMessages.get(id) || "",
		receive: (command) => callback?.(command),
		state: () => ({ ...latestState })
	});
	// The staff URL selects a local interface. Access to the kiosk itself
	// must be controlled by the host.
	const staff = location.pathname === "/board.html" && new URLSearchParams(location.search).get("operator") === "1";
	window.GullpostBoard = Object.freeze({
		localDay, readBoard, maintain, subscribe, VERSION, COURSE, ...(staff ? { clearDay } : {})
	});
})();
