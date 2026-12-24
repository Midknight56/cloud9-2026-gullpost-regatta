"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

class FakeElement {
	constructor(id, ownerDocument) {
		this.id = id;
		this.tagName = id === "initials" ? "FORM" : id === "initials-input" ? "INPUT" : "BUTTON";
		this.ownerDocument = ownerDocument;
		this.listeners = new Map();
		this.children = [];
		this.dataset = {};
		this.hidden = false;
		this.value = "";
		this.textContent = "";
	}

	addEventListener(type, listener) {
		const listeners = this.listeners.get(type) || [];
		listeners.push(listener);
		this.listeners.set(type, listeners);
	}

	dispatch(type, event = {}) {
		for (const listener of this.listeners.get(type) || []) listener({ target: this, ...event });
	}

	closest(selector) {
		for (let node = this; node; node = node.parentElement) if (selector === "#initials" && node.id === "initials") return node;
		return null;
	}

	contains(element) {
		for (let node = element; node; node = node.parentElement) if (node === this) return true;
		return false;
	}

	focus() {
		this.ownerDocument.activeElement = this;
	}

	click() {
		this.clicks = (this.clicks || 0) + 1;
		this.dispatch("click");
		if (this.type === "submit") this.parentElement.requestSubmit();
	}

	requestSubmit() {
		this.submissions = (this.submissions || 0) + 1;
		this.dispatch("submit", { preventDefault() {} });
	}

	getBoundingClientRect() {
		return { width: 1280, height: 720 };
	}

	setPointerCapture() {}
	scrollIntoView() {}
	replaceChildren(...children) {
		this.children = children;
		for (const child of children) child.parentElement = this;
	}
}

function makePage() {
	const windowListeners = new Map();
	const documentListeners = new Map();
	const document = {
		activeElement: null,
		hidden: false,
		body: { dataset: {} },
		addEventListener(type, listener) {
			const listeners = documentListeners.get(type) || [];
			listeners.push(listener);
			documentListeners.set(type, listeners);
		},
		dispatch(type, event = {}) {
			for (const listener of documentListeners.get(type) || []) listener(event);
		},
		createElement: (tag) => new FakeElement(tag, document),
		getElementById(id) {
			if (!elements.has(id)) elements.set(id, new FakeElement(id, document));
			return elements.get(id);
		}
	};
	const elements = new Map();
	for (const id of ["canvas", "loader", "progress", "progress-copy", "mobile-readout", "mobile-tap", "initials", "initials-input",
		"initials-countdown", "mobile-actions", "initials-skip", "recovery", "lease-status", "board-link", "game-status", "mobile-controls", "dock"]) {
		document.getElementById(id);
	}
	const form = document.getElementById("initials");
	const input = document.getElementById("initials-input");
	const save = new FakeElement("initials-save", document);
	const skip = document.getElementById("initials-skip");
	form.hidden = true;
	input.parentElement = form;
	save.parentElement = form;
	save.type = "submit";
	skip.parentElement = form;
	form.children = [input, save, skip];
	const window = {
		devicePixelRatio: 1,
		gullpostExport: { engine: { startGame: () => new Promise(() => {}) }, godotConfig: {} },
		addEventListener(type, listener) {
			const listeners = windowListeners.get(type) || [];
			listeners.push(listener);
			windowListeners.set(type, listeners);
		}
	};
	const boards = { today: ["same-run", "skip-run", "save-button-run"], "2026-12-23": ["gullpost-regatta/0.5.0/G01/2026-12-23/late-run"] };
	const saved = [];
	let currentAlias = "RND";
	const state = { phase: "results", run: "same-run" };
	const context = {
		Element: FakeElement,
		window,
		document,
		location: { protocol: "http:" },
		performance: { now: () => 0 },
		Engine: { isWebGLAvailable: () => true },
		Gullpost: {
			state: () => ({ ...state }),
			saveInitials: async (run, alias) => { saved.push({ run, alias }); currentAlias = alias; return true; },
			alias: () => currentAlias,
			receive: () => {}
		},
		GullpostLogic: {
			cleanInitials: (value) => value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3),
			isTopTen: (rows, run) => rows.includes(run)
		},
		GullpostBoard: { readBoard: async (day = "today") => boards[day] || [] },
		setTimeout: () => 1,
		clearTimeout: () => {},
		setInterval: () => 1,
		clearInterval: () => {},
		ResizeObserver: class {}
	};
	vm.runInNewContext(fs.readFileSync(require.resolve("../booth/launch.js"), "utf8"), context, { filename: "booth/launch.js" });
	const gameKeys = [];
	window.addEventListener("keydown", (event) => gameKeys.push(event.key), true);
	function keydown(target, key, { repeat = false, isComposing = false } = {}) {
		const event = {
			target,
			key,
			repeat,
			isComposing,
			defaultPrevented: false,
			immediateStopped: false,
			preventDefault() { this.defaultPrevented = true; },
			stopImmediatePropagation() { this.immediateStopped = true; }
		};
		for (const listener of windowListeners.get("keydown") || []) {
			listener(event);
			if (event.immediateStopped) break;
		}
		return event;
	}
	return { document, elements, form, input, save, skip, state, saved, gameKeys, keydown, alias: () => currentAlias,
		setAlias: (value) => { currentAlias = value; } };
}

async function main() {
	const page = makePage();
	const { document, form, input, save, skip, state, saved, gameKeys, keydown, alias, setAlias } = page;
	document.dispatch("gullpost:saved");
	await new Promise(setImmediate);
	assert.equal(form.hidden, false, "a ranked result opens the initials bar");
	input.value = "ABC";
	document.activeElement = input;
	const digit = keydown(input, "1");
	assert.equal(digit.immediateStopped, true);
	assert.equal(form.hidden, false, "typing initials leaves the bar open");
	const beforeSpace = keydown(input, " ");
	assert.equal(beforeSpace.defaultPrevented, true);
	assert.equal(beforeSpace.immediateStopped, true);
	assert.equal(form.hidden, false, "Space in the initials box leaves the bar open");
	assert.equal(form.submissions || 0, 0, "Space in the initials box does not submit");
	assert.equal(state.phase, "results");
	assert.equal(state.run, "same-run");
	const composingEnter = keydown(input, "Enter", { isComposing: true });
	assert.equal(composingEnter.defaultPrevented, true);
	assert.equal(composingEnter.immediateStopped, true);
	assert.equal(form.submissions || 0, 0, "Enter during composition does not submit");
	const heldEnter = keydown(input, "Enter", { repeat: true });
	assert.equal(heldEnter.defaultPrevented, true);
	assert.equal(heldEnter.immediateStopped, true);
	assert.equal(form.submissions || 0, 0, "a held Enter does not submit");
	const enter = keydown(input, "Enter");
	assert.equal(enter.defaultPrevented, true);
	assert.equal(enter.immediateStopped, true);
	await new Promise(setImmediate);
	assert.equal(form.submissions, 1, "Enter in the initials box submits the form");
	assert.equal(form.hidden, true, "submitting initials hides the bar");
	assert.equal(document.activeElement.id, "canvas", "submitting initials restores game keyboard focus");
	assert.deepEqual(saved, [{ run: "same-run", alias: "ABC" }]);
	assert.equal(state.phase, "results");
	assert.equal(state.run, "same-run");
	const repeatedEnter = keydown(input, "Enter", { repeat: true });
	assert.equal(repeatedEnter.immediateStopped, true, "a repeated Enter cannot reach the game after the bar closes");
	assert.equal(form.submissions, 1, "a repeated Enter does not submit again");
	assert.deepEqual(gameKeys, [], "initials Enter and Space never reach the game");

	state.run = "skip-run";
	const randomAlias = "RND";
	setAlias(randomAlias);
	document.dispatch("gullpost:saved");
	await new Promise(setImmediate);
	assert.equal(form.hidden, false, "a new ranked result opens the initials bar");
	document.activeElement = skip;
	const skipEnter = keydown(skip, "Enter");
	assert.equal(skipEnter.defaultPrevented, true);
	assert.equal(skipEnter.immediateStopped, true);
	assert.equal(skip.clicks, 1, "Enter activates the focused Skip button");
	assert.equal(form.hidden, true, "keyboard Skip hides the bar");
	assert.equal(document.activeElement.id, "canvas", "keyboard Skip restores game keyboard focus");
	assert.equal(state.phase, "results");
	assert.equal(state.run, "skip-run");
	assert.equal(alias(), "RND", "skipping initials keeps the random alias");
	assert.equal(saved.length, 1, "skipping initials does not save a new alias");
	assert.deepEqual(gameKeys, [], "Skip activation does not leak its key to the game");

	state.run = "save-button-run";
	document.dispatch("gullpost:saved");
	await new Promise(setImmediate);
	input.value = "XYZ";
	const saveSpace = keydown(save, " ");
	assert.equal(saveSpace.immediateStopped, true);
	assert.equal(save.clicks, 1, "Space activates the Save button");
	await new Promise(setImmediate);
	assert.equal(form.submissions, 2, "Save button activation follows the form submit path");
	assert.deepEqual(saved[1], { run: "save-button-run", alias: "XYZ" });
	assert.equal(form.hidden, true);

	state.run = "gullpost-regatta/0.5.0/G01/2026-12-23/late-run";
	document.dispatch("gullpost:saved");
	await new Promise(setImmediate);
	assert.equal(form.hidden, false, "a run that began before midnight still opens the initials bar");
	await lateConfig();
	staffPage();
	console.log("launch key checks passed");
}

// The score code of the pages, loaded as if the page stood at this address.
function loadBridge(pathname, search, fetch) {
	const window = { addEventListener() {} };
	const context = vm.createContext({
		window,
		document: { documentElement: { dataset: {}, style: { setProperty() {} } }, hidden: false, addEventListener() {}, dispatchEvent() {} },
		location: { pathname, search, origin: "http://127.0.0.1" },
		crypto: globalThis.crypto,
		CustomEvent: class {},
		URL,
		URLSearchParams,
		setInterval: () => 1,
		fetch
	});
	for (const file of ["booth-logic.js", "score-bridge.js"]) {
		vm.runInContext(fs.readFileSync(require.resolve("../booth/" + file), "utf8"), context, { filename: "booth/" + file });
		context.GullpostLogic = window.GullpostLogic;
	}
	return window;
}

// The booth file can arrive after the game has drawn its title. The page then tells the game.
async function lateConfig() {
	const told = [];
	let answer;
	const window = loadBridge("/", "", () => new Promise((resolve) => {
		answer = () => resolve({ ok: true, json: async () => ({ name: "Late Booth" }) });
	}));
	window.Gullpost.register((command) => told.push(command));
	assert.equal(JSON.parse(window.Gullpost.config()).name, "Cloud9 x JetBrains booth");
	answer();
	await new Promise(setImmediate);
	assert.equal(JSON.parse(window.Gullpost.config()).name, "Late Booth");
	assert.ok(told.includes("config"), "the game hears that a slow booth file has arrived");
}

// A web host can hold the game in a folder of its site. The staff page must open there too, and guests must never get the reset.
function staffPage() {
	const canClear = (pathname, search) => "clearDay" in loadBridge(pathname, search, () => new Promise(() => {})).GullpostBoard;
	assert.equal(canClear("/board.html", "?operator=1"), true, "the staff page at the root of a site");
	assert.equal(canClear("/cloud9-2026-gullpost-regatta/board.html", "?operator=1"), true, "the staff page in a folder of a site");
	assert.equal(canClear("/cloud9-2026-gullpost-regatta/board.html", ""), false, "the board that guests see");
	assert.equal(canClear("/cloud9-2026-gullpost-regatta/", "?operator=1"), false, "the game page");
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});