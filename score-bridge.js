(() => {
	"use strict";
	const VERSION = "0.5.0";
	const COURSE = "G01";
	const GAME = "gullpost-regatta";
	const SCHEMA = 1;
	const DB = GAME + "-scores";
	const DB_REVISION = 2;
	const LEASE_TTL = 5500;
	const RETENTION_DAYS = 14;
	const SEAT_NAME = GAME + "-seat";
	let sessionToken = crypto.randomUUID();
	const birds = ["Tern", "Gull", "Petrel", "Skua", "Puffin", "Heron"];
	const activeRuns = new Map();
	const runAliases = new Map();
	const savedRows = new Map();
	const openJobs = new Set();
	const STOPPED = Error("The page went to sleep");
	const resultMessages = new Map();
	let config = GullpostLogic.parseConfig({});
	let hasGoodConfig = false;
	let openPromise;
	let maintainedDay;
	let maintaining = false;
	let notify;
	let callback;
	let lease = "pending";
	let askedSince;
	let lastRun = "";
	let latestState = {};
	let asleep = false;
	let awake = Promise.resolve();
	let wake;
	try {
		notify = new BroadcastChannel(GAME + "-board");
	} catch {
		// Polling handles updates when BroadcastChannel is unavailable.
	}

	// A reload is the same tab, so the game takes its own seat name back. Without it, the old lease keeps the player out for
	// five seconds. The name leaves the tab's store when the game starts, so a copied tab never gets it.
	function seatName(step) {
		try {
			if (step === "keep") sessionStorage.setItem(SEAT_NAME, sessionToken);
			else {
				const kept = sessionStorage.getItem(SEAT_NAME);
				sessionStorage.removeItem(SEAT_NAME);
				return kept;
			}
		} catch {
			// No tab store: a new name waits until the old lease ends.
		}
	}

	function localDay(time = new Date()) {
		const pad = (value) => String(value).padStart(2, "0");
		return time.getFullYear() + "-" + pad(time.getMonth() + 1) + "-" + pad(time.getDate());
	}

	function luminance(color) {
		const channels = color.slice(1).match(/.{2}/g).map((part) => parseInt(part, 16) / 255)
			.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
		return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
	}

	function contrast(first, second) {
		const levels = [luminance(first), luminance(second)].sort((a, b) => b - a);
		return (levels[0] + 0.05) / (levels[1] + 0.05);
	}

	function applyConfig() {
		const root = document.documentElement;
		root.style.setProperty("--gold", config.accent);
		root.style.setProperty("--gold-text", contrast(config.accent, "#102638") >= 4.5 &&
			contrast(config.accent, "#17364b") >= 4.5 ? config.accent : "#e3be7a");
		root.style.setProperty("--gold-ink", contrast(config.accent, "#102638") >= contrast(config.accent, "#fff4d4")
			? "#102638" : "#fff4d4");
	}

	async function refreshConfig() {
		const previous = JSON.stringify(config);
		try {
			const response = await fetch("booth.json", { cache: "no-store" });
			if (!response.ok) throw Error("Booth config request failed");
			config = GullpostLogic.parseConfig(await response.json());
			hasGoodConfig = true;
		} catch {
			if (!hasGoodConfig) config = GullpostLogic.parseConfig({});
		}
		applyConfig();
		if (JSON.stringify(config) !== previous) {
			document.dispatchEvent(new CustomEvent("gullpost:config", { detail: config }));
			callback?.("config");
		}
		return config;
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
		if (asleep) throw STOPPED;
		return new Promise((resolve, reject) => {
			const tx = db.transaction(tables, mode);
			let value;
			let failure;
			const stop = () => {
				tx.abort();
				failure = STOPPED;
			};
			openJobs.add(stop);
			tx.oncomplete = () => {
				openJobs.delete(stop);
				resolve(value);
			};
			tx.onabort = () => {
				openJobs.delete(stop);
				reject(failure || tx.error || Error("Score transaction aborted"));
			};
			Promise.resolve().then(() => change(tx)).then((result) => { value = result; }).catch((error) => {
				if (failure) return;
				failure = error;
				tx.abort();
			});
		});
	}

	// The browser can keep a page that the guest leaves, for the Back button. That page sleeps at once, also in the middle of a
	// store job. In Safari every other page then waits behind that job. So the page stops its jobs before it sleeps.
	window.addEventListener("pagehide", (event) => {
		if (!event.persisted || asleep) return;
		asleep = true;
		awake = new Promise((resolve) => { wake = resolve; });
		for (const stop of openJobs) {
			try {
				stop();
			} catch {
				// This job is already at its end.
			}
		}
	});
	window.addEventListener("pageshow", () => {
		asleep = false;
		wake?.();
	});

	// A job that the sleep stopped starts again when the page wakes.
	async function transactAwake(tables, mode, change) {
		for (;;) {
			try {
				return await transact(tables, mode, change);
			} catch (error) {
				if (error !== STOPPED) throw error;
				await awake;
			}
		}
	}

	async function claim() {
		void refreshConfig();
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
		} catch (error) {
			if (error === STOPPED) return lease;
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

	// The seat is not known in the first moment of a page. The game asks again with each picture. A store that gives no answer
	// for two seconds does not keep a guest out: that turn is played without a place on the board.
	function storeIsSilent() {
		askedSince ??= performance.now();
		return performance.now() - askedSince > 2000;
	}

	function start(practice) {
		if (lease === "pending" && !storeIsSilent()) return JSON.stringify({ pending: true });
		if (lease === "spectator") return JSON.stringify({ spectator: true });
		activeRuns.clear();
		resultMessages.clear();
		const day = localDay();
		const alias = birds[crypto.getRandomValues(new Uint32Array(1))[0] % birds.length] +
			" " + String(1 + crypto.getRandomValues(new Uint32Array(1))[0] % 999).padStart(3, "0");
		const run = idFor(day);
		lastRun = run;
		runAliases.set(run, alias);
		if (!practice && lease === "active") activeRuns.set(run, { alias, day, created: Date.now() });
		document.dispatchEvent(new CustomEvent("gullpost:start", { detail: { run } }));
		return JSON.stringify({ alias, day, run: activeRuns.has(run) ? run : "" });
	}

	function announce(day) {
		try {
			notify?.postMessage({ version: SCHEMA, day });
		} catch {
			// The transaction already committed. The board also polls for changes.
		}
	}

	async function finish(id, points, centered, caught, accepted, distance, stampText) {
		const ticket = activeRuns.get(id);
		const roundedDistance = Math.round(distance * 1000) / 1000;
		const stamps = typeof stampText === "string" && /^(?:0|60|100)(?:,(?:0|60|100)){7}$/.test(stampText)
			? stampText.split(",").map(Number) : [];
		const score = { points, centered, caught, accepted, distance: roundedDistance };
		if (!ticket || !GullpostLogic.validScore(score) || stamps.length !== 8 ||
			stamps.reduce((sum, stamp) => sum + stamp, 0) !== points ||
			stamps.filter((stamp) => stamp === 100).length !== centered ||
			stamps.filter((stamp) => stamp >= 60).length !== caught) return;
		activeRuns.delete(id);
		const finishTime = Date.now();
		const elapsed = finishTime - ticket.created;
		if (elapsed < 40000 || elapsed > 60000) {
			resultMessages.set(id, "Temporary score · invalid run timing");
			return;
		}
		const row = { game: GAME, version: VERSION, course: COURSE, day: ticket.day, id,
			alias: ticket.alias, finished: finishTime, points, centered, caught, distance: roundedDistance, stamps };
		for (let saved = false; !saved;) {
			try {
				await transact(["state", "runs"], "readwrite", async (tx) => {
					const holder = await request(tx.objectStore("state").get("booth"));
					if (holder?.token !== sessionToken || holder.until < Date.now()) throw Error("Booth lease expired");
					tx.objectStore("runs").add(row);
				});
				saved = true;
			} catch (error) {
				if (error !== STOPPED) {
					resultMessages.set(id, "Temporary score · board write failed");
					return;
				}
				// The guest left in the moment of the save. When the page wakes, it takes its seat again and saves the score.
				await awake;
				await claim();
			}
		}
		savedRows.set(id, row);
		announce(row.day);
		document.dispatchEvent(new CustomEvent("gullpost:saved", { detail: { id, day: row.day } }));
		try {
			const standings = await readBoard(row.day);
			resultMessages.set(id, GullpostLogic.rankLine(standings, id, config.scoreToBeat));
		} catch {
			resultMessages.set(id, "Saved · check the daily board");
		}
	}

	async function readBoard(day = localDay()) {
		const key = [GAME, VERSION, COURSE, day];
		const rows = await transactAwake("runs", "readonly",
			(tx) => request(tx.objectStore("runs").index("daily").getAll(key)));
		return GullpostLogic.rankRows(rows);
	}

	async function saveInitials(id, value) {
		const initials = GullpostLogic.cleanInitials(value);
		const alias = GullpostLogic.initialsAlias(initials, id);
		if (!alias || !savedRows.has(id)) return false;
		const updated = await transactAwake("runs", "readwrite", async (tx) => {
			const store = tx.objectStore("runs");
			const row = await request(store.get(id));
			if (!row) return null;
			row.alias = alias;
			store.put(row);
			return row;
		});
		if (!updated) return false;
		savedRows.set(id, updated);
		runAliases.set(id, alias);
		announce(updated.day);
		return true;
	}

	function qr(id) {
		const row = savedRows.get(id);
		if (!row) return "";
		const card = { day: row.day, alias: runAliases.get(id) || row.alias, points: row.points,
			centered: row.centered, caught: row.caught, distance: row.distance, stamps: row.stamps };
		try {
			const url = GullpostLogic.postcardUrl(config, location.origin, card);
			return JSON.stringify({ rows: GullpostLogic.qrRows(url) });
		} catch {
			return "";
		}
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
		sessionToken = seatName("take") || sessionToken;
		window.addEventListener("blur", () => callback("blur"));
		window.addEventListener("focus", () => callback("focus"));
		document.addEventListener("visibilitychange", () => {
			if (!document.hidden) void maintain();
			callback(document.hidden ? "blur" : "focus");
		});
		window.addEventListener("pagehide", () => {
			seatName("keep");
			// A page that sleeps keeps its seat for the few seconds of the lease.
			if (!asleep) void relinquish();
		});
		window.addEventListener("pageshow", () => {
			seatName("take");
			void claim();
		});
		claim();
		setInterval(claim, 1250);
	}

	// True when the scoreboard is open in a tab of its own.
	function board() {
		return !document.dispatchEvent(new CustomEvent("gullpost:board", { cancelable: true }));
	}

	function subscribe(listener) {
		if (notify) notify.addEventListener("message", (event) => {
			if (event.data?.version === SCHEMA) listener();
		});
	}

	window.Gullpost = Object.freeze({
		schema: SCHEMA, register, start, finish, update, board,
		config: () => JSON.stringify(config), saveInitials, qr,
		alias: (id) => runAliases.get(id) || "",
		result: (id) => resultMessages.get(id) || "",
		receive: (command) => callback?.(command),
		state: () => ({ ...latestState, run: lastRun })
	});
	// The staff URL selects a local interface. Access to the kiosk itself
	// must be controlled by the host.
	const staff = location.pathname.endsWith("/board.html") && new URLSearchParams(location.search).get("operator") === "1";
	window.GullpostBoard = Object.freeze({
		localDay, readBoard, maintain, subscribe, VERSION, COURSE, ...(staff ? { clearDay } : {})
	});
	applyConfig();
	void refreshConfig();
})();
