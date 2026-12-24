"use strict";

const assert = require("node:assert/strict");
const childProcess = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

let checks = 0;
let failures = 0;
let skipped = 0;
const SKIP = Symbol("skip");
function check(name, work) {
	try {
		if (work() === SKIP) {
			skipped++;
			return;
		}
		checks++;
	} catch (error) {
		checks++;
		failures++;
		console.error("FAIL " + name + ": " + error.message);
	}
}
function report() {
	console.log(checks + " checks, " + failures + " failures" + (skipped ? ", " + skipped + " skipped" : ""));
	if (failures) process.exitCode = 1;
}

let logic;
check("module loads", () => { logic = require("../booth/booth-logic.js"); });
if (!logic) {
	report();
	process.exit();
}

const qr = require("../booth/qrcodegen.js");

check("rank tie breaks and competition ranks without mutating input", () => {
	const rows = [
		{ id: "e", points: 400, distance: 20, finished: 5 },
		{ id: "c", points: 400, distance: 10, finished: 20 },
		{ id: "b", points: 400, distance: 10, finished: 10 },
		{ id: "a", points: 300, distance: 0, finished: 1 },
		{ id: "d", points: 400, finished: 1 },
		{ id: "f", points: 500, distance: 100, finished: 2 }
	];
	const before = structuredClone(rows);
	assert.deepEqual(logic.rankRows(rows).map((row) => [row.id, row.rank]), [
		["f", 1], ["b", 2], ["c", 2], ["e", 4], ["d", 5], ["a", 6]
	]);
	assert.deepEqual(rows, before);
	const equal = logic.rankRows([
		{ id: "later", points: 1, distance: 2, finished: 3 },
		{ id: "earlier", points: 1, distance: 2, finished: 1 },
		{ id: "next", points: 0, distance: 0, finished: 1 }
	]);
	assert.deepEqual(equal.map((row) => [row.id, row.rank]), [["earlier", 1], ["later", 1], ["next", 3]]);
});

check("the rank line names what a guest can still beat", () => {
	const standings = logic.rankRows([
		{ id: "first", points: 520, distance: 627, finished: 1 },
		{ id: "tied", points: 520, distance: 629, finished: 2 },
		{ id: "lower", points: 460, distance: 100, finished: 3 }
	]);
	assert.equal(logic.rankLine(standings, "first", null), "Daily rank #1 \u00b7 Daily best");
	assert.equal(logic.rankLine(standings, "lower", null), "Daily rank #3 \u00b7 Score to beat 520");
	assert.equal(logic.rankLine(standings, "lower", 700), "Daily rank #3 \u00b7 Score to beat 700");
	assert.equal(logic.rankLine(standings, "first", 400), "Daily rank #1 \u00b7 Daily best");
	// Only the guest in first place reads "Daily best". A guest with the same points and a larger total miss is second.
	assert.equal(logic.rankLine(standings, "tied", null), "Daily rank #2 \u00b7 Tied on points");
	const equal = logic.rankRows([{ id: "a", points: 800, distance: 90, finished: 1 }, { id: "b", points: 800, distance: 90, finished: 2 }]);
	for (const id of ["a", "b"]) assert.equal(logic.rankLine(equal, id, null), "Daily rank #1 \u00b7 Daily best");
});

check("parseConfig returns defaults and sanitizes fields", () => {
	const defaults = { name: "Cloud9 x JetBrains booth", accent: "#e3be7a", logo: "", scoreToBeat: null, siteUrl: "", pin: "" };
	assert.deepEqual(logic.parseConfig(null), defaults);
	assert.deepEqual(logic.parseConfig("x"), defaults);
	assert.deepEqual(logic.parseConfig({}), defaults);
	assert.equal(logic.parseConfig({ name: "x".repeat(50) }).name, "x".repeat(40));
	assert.equal(logic.parseConfig({ accent: "#12abZZ" }).accent, defaults.accent);
	for (const logo of ["../x.png", "http://a/b.png", "/abs.png", "C:\\x.png"]) {
		assert.equal(logic.parseConfig({ logo }).logo, "");
	}
	assert.equal(logic.parseConfig({ logo: "img/logo.png" }).logo, "img/logo.png");
	for (const scoreToBeat of [-1, 801, 1.5, "5"]) {
		assert.equal(logic.parseConfig({ scoreToBeat }).scoreToBeat, null);
	}
	assert.equal(logic.parseConfig({ siteUrl: "  https://example.com/path/?q=1#top/  " }).siteUrl, "https://example.com/path");
	for (const pin of ["123", "12345", 1234, "12a4"]) assert.equal(logic.parseConfig({ pin }).pin, "");
	assert.equal(logic.parseConfig({ pin: "0420" }).pin, "0420");
});

check("score validation checks score fields and bounded three-decimal distance", () => {
	assert.equal(logic.validScore({ points: 320, centered: 2, caught: 4, accepted: 5, distance: 87.4 }), true);
	assert.equal(logic.validScore({ points: 800, centered: 8, caught: 8, accepted: 8, distance: 10240 }), true);
	for (const distance of [-0.001, 10240.001, 1.0001, NaN, Infinity]) {
		assert.equal(logic.validScore({ points: 320, centered: 2, caught: 4, accepted: 5, distance }), false);
	}
	assert.equal(logic.validScore({ points: 321, centered: 2, caught: 4, accepted: 5, distance: 0 }), false);
});

check("PIN success, consecutive failures, lockout and expiry", () => {
	const config = { pin: "0420" };
	let state = { wrong: 0, lockedUntil: 0 };
	let result = logic.checkPin("0420", config, state, 1000);
	assert.equal(result.ok, true);
	assert.deepEqual(result.state, { wrong: 0, lockedUntil: 0 });
	state = result.state;
	result = logic.checkPin("12", config, state, 2000);
	assert.deepEqual(result, { ok: false, reason: "wrong", state: { wrong: 1, lockedUntil: 0 } });
	state = result.state;
	result = logic.checkPin(420, config, state, 3000);
	assert.deepEqual(result.state, { wrong: 2, lockedUntil: 0 });
	state = result.state;
	result = logic.checkPin("0000", config, state, 4000);
	assert.deepEqual(result, { ok: false, reason: "wrong", state: { wrong: 0, lockedUntil: 34000 } });
	state = result.state;
	assert.deepEqual(logic.checkPin("0420", config, state, 33999), { ok: false, reason: "locked", state });
	assert.deepEqual(logic.checkPin("0420", config, state, 34000), { ok: true, state: { wrong: 0, lockedUntil: 0 } });
	assert.deepEqual(logic.checkPin("0420", { pin: "" }, state, 40000), { ok: false, reason: "no-pin", state });
});

check("initials and top-ten boundaries", () => {
	assert.equal(logic.cleanInitials("a1b!cd"), "ABC");
	assert.equal(logic.initialsAlias(" a1b!cd ", "unused"), "ABC");
	assert.equal(logic.initialsAlias("123", "unused"), "");
	const rows = Array.from({ length: 11 }, (_, i) => ({ id: "r" + (i + 1), points: 100 - i, distance: i, finished: i }));
	assert.equal(logic.isTopTen(rows, "r10"), true);
	assert.equal(logic.isTopTen(rows, "r11"), false);
	assert.equal(logic.isTopTen([...rows, { id: "tie", points: 91, distance: 9, finished: 100 }], "tie"), true);
	assert.equal(logic.isTopTen(rows, "missing"), false);
});

function postcard(alias = "Tern 123") {
	return { day: "2026-12-18", alias, points: 520, centered: 4, caught: 6, distance: 87.4,
		stamps: [100, 100, 60, 0, 100, 60, 100, 0] };
}

check("postcard encode/decode round trips 200 seeded valid cards", () => {
	let seed = 0x5eed1234;
	function random() {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 0x100000000;
	}
	for (let n = 0; n < 200; n++) {
		const stamps = Array.from({ length: 8 }, () => [0, 60, 100][Math.floor(random() * 3)]);
		if (stamps.every((stamp) => stamp === 0)) stamps[Math.floor(random() * 8)] = 60;
		const centered = stamps.filter((stamp) => stamp === 100).length;
		const caught = stamps.filter((stamp) => stamp >= 60).length;
		const card = { day: "2026-12-18", alias: "Gull " + n, points: centered * 100 + (caught - centered) * 60,
			centered, caught, distance: Math.round(random() * 9999000) / 1000, stamps };
		assert.deepEqual(logic.decodePostcard(logic.encodePostcard(card)), card);
	}
});

check("postcard decoder rejects invalid, missing, duplicate and extra fields", () => {
	const encoded = logic.encodePostcard(postcard());
	const cases = [
		encoded.replace("v=1", "v=2"),
		encoded.replace(/&a=[^&]*/, ""),
		encoded + "&x=1",
		encoded + "&a=again",
		encoded.replace("p=520", "p=519"),
		encoded.replace("s=22102120", "s=221021200"),
		encoded.replace("s=22102120", "s=22302120"),
		encoded.replace("s=22102120", "s=100,100,60,0,100,60,100,0"),
		encoded.replace("a=Tern%20123", "a=%3Cbad%3E"),
		encoded.replace("m=87.4", "m=NaN"),
		encoded.replace("m=87.4", "m=10241"),
		encoded.replace("m=87.4", "m=1.0001"),
		encoded.replace("d=2026-12-18", "d=2026-02-30"),
		encoded.replace("a=Tern%20123", "a=%ZZ")
	];
	for (const value of cases) assert.equal(logic.decodePostcard(value), null, value);
	assert.deepEqual(logic.decodePostcard("#" + encoded), postcard());
});

check("postcard URL with maximum ordinary alias stays compact and fits QR version 9", () => {
	const longAliasCard = { ...postcard("A".repeat(24)) };
	const url = logic.postcardUrl({ siteUrl: "" }, "https://example.com", longAliasCard);
	assert.ok(url.length <= 160, "URL length was " + url.length);
	const code = qr.QrCode.encodeText(url, qr.QrCode.Ecc.LOW);
	assert.ok(code.version <= 9, "QR version was " + code.version);
});

check("non ASCII and over long aliases are refused so the QR code stays small", () => {
	assert.equal(logic.decodePostcard(logic.encodePostcard(postcard("Tern 123"))).alias, "Tern 123");
	for (const alias of ["\u{1F426}".repeat(24), "A".repeat(25), "", "a<b", "Tern\n1"]) {
		assert.throws(() => logic.encodePostcard(postcard(alias)), alias.slice(0, 8));
	}
});

const qrCards = [postcard(), ...Array.from({ length: 4 }, (_, i) => ({ ...postcard("Skua " + i), points: 160,
		centered: 1, caught: 2, stamps: [100, 60, 0, 0, 0, 0, 0, 0], distance: i + 0.125 }))];

check("QR matrix is square, binary and deterministic", () => {
	for (const card of qrCards) {
		const url = logic.postcardUrl({ siteUrl: "" }, "https://example.com", card);
		const rows = logic.qrRows(url);
		assert.ok(rows.length > 0);
		assert.ok(rows.every((row) => row.length === rows.length && /^[01]+$/.test(row)));
		assert.deepEqual(logic.qrRows(url), rows);
	}
});

// The public address of the game is long, and a perfect run has the longest link.
const live = { siteUrl: "https://midknight56.github.io/cloud9-2026-gullpost-regatta/" };
const perfectCard = (alias) => ({ ...postcard(alias), points: 800, centered: 8, caught: 8, stamps: Array(8).fill(100), distance: 109.825 });

check("a perfect run keeps the big dots of the QR code", () => {
	// ui/Postcard.gd draws 3 units per dot while rows * 3 + 24 fits in 176. A bigger code gets 2, too small for a phone.
	for (const alias of ["ABC", "Petrel 999", "A".repeat(24)]) {
		const url = logic.postcardUrl(live, "", perfectCard(alias));
		const count = logic.qrRows(url).length;
		assert.ok(count * 3 + 24 <= 176, url.length + " characters make " + count + " rows");
	}
});

check("Screens and pages say scoreboard in one word and points out of 800", () => {
	for (const folder of ["booth", "ui"]) for (const name of fs.readdirSync(folder)) {
		if (!/\.(html|js|gd)$/.test(name)) continue;
		const text = fs.readFileSync(path.join(folder, name), "utf8");
		assert.doesNotMatch(text, /score board/i, folder + "/" + name);
		assert.doesNotMatch(text, /Points of \d/, folder + "/" + name);
	}
});

const readCards = [...qrCards.map((card) => [{ siteUrl: "" }, card]), [live, perfectCard("Petrel 999")]];
for (const [index, [config, card]] of readCards.entries()) {
	check("OpenCV decodes QR card " + (index + 1), () => {
		const url = logic.postcardUrl(config, "https://example.com", card);
		const rows = logic.qrRows(url);
		const matrixPath = path.join(process.env.TEMP || os.tmpdir(), "gullpost-qr-" + process.pid + "-" + index + ".txt");
		try {
			fs.writeFileSync(matrixPath, rows.join("\n"), "utf8");
			const output = childProcess.execFileSync("python", ["tests/qr_decode_check.py", matrixPath, url], { encoding: "utf8" }).trim();
			if (output === "SKIP no cv2") return SKIP;
			assert.equal(output, "OK");
		} finally {
			fs.rmSync(matrixPath, { force: true });
		}
	});
}

report();