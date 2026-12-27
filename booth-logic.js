(() => {
	"use strict";

	const DEFAULT_NAME = "Cloud9 x JetBrains booth";
	const DEFAULT_ACCENT = "#e3be7a";
	const POSTCARD_KEYS = ["v", "d", "a", "p", "c", "k", "m", "s"];
	// One digit for each stop in the link: 0 missed, 1 caught, 2 centered. A short link keeps the dots of the QR code big.
	const STAMP_POINTS = [0, 60, 100];

	function parseConfig(value) {
		const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
		const name = typeof source.name === "string" && source.name.trim()
			? source.name.trim().slice(0, 40)
			: DEFAULT_NAME;
		const accent = typeof source.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(source.accent)
			? source.accent
			: DEFAULT_ACCENT;
		const logo = typeof source.logo === "string" && /^[A-Za-z0-9_./-]*$/.test(source.logo) &&
			!source.logo.includes("..") && !source.logo.startsWith("/") && !source.logo.startsWith("\\") && !source.logo.includes("//")
			? source.logo
			: "";
		const scoreToBeat = Number.isInteger(source.scoreToBeat) && source.scoreToBeat >= 0 && source.scoreToBeat <= 800
			? source.scoreToBeat
			: null;
		let siteUrl = "";
		if (typeof source.siteUrl === "string") {
			const candidate = source.siteUrl.trim();
			if (/^https?:\/\//i.test(candidate)) {
				try {
					const parsed = new URL(candidate);
					if ((parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname) {
						siteUrl = candidate.split(/[?#]/, 1)[0].replace(/\/+$/, "");
					}
				} catch {
					// Invalid URLs leave the public site unset.
				}
			}
		}
		const pin = typeof source.pin === "string" && /^\d{4}$/.test(source.pin) ? source.pin : "";
		return { name, accent, logo, scoreToBeat, siteUrl, pin };
	}

	function rankRows(rows) {
		const sorted = rows.map((row) => ({ row, distance: row.distance === undefined ? Infinity : row.distance }))
			.sort((a, b) => {
				if (a.row.points !== b.row.points) return b.row.points - a.row.points;
				if (a.distance !== b.distance) return a.distance - b.distance;
				if (a.row.finished !== b.row.finished) return a.row.finished - b.row.finished;
				const aId = String(a.row.id);
				const bId = String(b.row.id);
				return aId < bId ? -1 : aId > bId ? 1 : 0;
			});
		let lastPoints;
		let lastDistance;
		let rank = 0;
		return sorted.map(({ row, distance }, index) => {
			if (index === 0 || row.points !== lastPoints || distance !== lastDistance) rank = index + 1;
			lastPoints = row.points;
			lastDistance = distance;
			return { ...row, rank };
		});
	}

	// The rank line of the postcard: the rank, and what this guest can still beat. `standings` comes from rankRows.
	function rankLine(standings, id, scoreToBeat) {
		const own = standings.find((row) => row.id === id);
		const above = standings.filter((row) => row.points > own.points).at(-1);
		const target = scoreToBeat !== null && scoreToBeat > own.points ? scoreToBeat : above?.points;
		const goal = target !== undefined ? "Score to beat " + target : own.rank === 1 ? "Daily best" : "Tied on points";
		return "Daily rank #" + own.rank + " \u00b7 " + goal;
	}

	function validScore(score) {
		if (!score || typeof score !== "object") return false;
		const { points, centered, caught, accepted, distance } = score;
		return [points, centered, caught, accepted].every(Number.isInteger) &&
			centered >= 0 && centered <= caught && caught <= accepted && accepted >= 1 && accepted <= 8 &&
			points === centered * 100 + (caught - centered) * 60 &&
			Number.isFinite(distance) && distance >= 0 && distance <= 8 * 1280 &&
			Math.round(distance * 1000) / 1000 === distance;
	}

	function isTopTen(rows, id) {
		const row = rankRows(rows).find((candidate) => candidate.id === id);
		return Boolean(row && row.rank <= 10);
	}

	function cleanInitials(text) {
		return (typeof text === "string" ? text : "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
	}

	function initialsAlias(initials, id) {
		void id;
		const clean = cleanInitials(initials);
		return clean.length >= 1 && clean.length <= 3 ? clean : "";
	}

	function copyPinState(state) {
		return { wrong: state.wrong, lockedUntil: state.lockedUntil };
	}

	function checkPin(entered, config, state, now) {
		const currentState = copyPinState(state);
		if (!config || config.pin === "") return { ok: false, reason: "no-pin", state: currentState };
		if (now < state.lockedUntil) return { ok: false, reason: "locked", state: currentState };
		if (typeof entered === "string" && entered === config.pin) {
			return { ok: true, state: { wrong: 0, lockedUntil: 0 } };
		}
		const wrong = state.wrong + 1;
		if (wrong >= 3) return { ok: false, reason: "wrong", state: { wrong: 0, lockedUntil: now + 30000 } };
		return { ok: false, reason: "wrong", state: { wrong, lockedUntil: 0 } };
	}

	function validDay(day) {
		if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
		const [year, month, date] = day.split("-").map(Number);
		const daysInMonth = [31, (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28,
			31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
		return month >= 1 && month <= 12 && date >= 1 && date <= daysInMonth[month - 1];
	}

	function validAlias(alias) {
		// Aliases are a bird name and a number, or up to three initials. ASCII only keeps the QR code small.
		return typeof alias === "string" && /^[A-Za-z0-9 ]{1,24}$/.test(alias);
	}

	function validPostcard(card) {
		if (!card || typeof card !== "object" || !validDay(card.day) || !validAlias(card.alias) ||
			!validScore({ ...card, accepted: 8 })) return false;
		if (!Array.isArray(card.stamps) || card.stamps.length !== 8 ||
			!card.stamps.every((stamp) => STAMP_POINTS.includes(stamp))) return false;
		const centered = card.stamps.filter((stamp) => stamp === 100).length;
		const caught = card.stamps.filter((stamp) => stamp >= 60).length;
		return card.centered === centered && card.caught === caught;
	}

	function encodePostcard(card) {
		if (!validPostcard(card)) throw new TypeError("Invalid postcard");
		return "v=1&d=" + card.day + "&a=" + encodeURIComponent(card.alias) +
			"&p=" + card.points + "&c=" + card.centered + "&k=" + card.caught +
			"&m=" + card.distance + "&s=" + card.stamps.map((stamp) => STAMP_POINTS.indexOf(stamp)).join("");
	}

	function decodePostcard(fragment) {
		if (typeof fragment !== "string") return null;
		const query = fragment.startsWith("#") ? fragment.slice(1) : fragment;
		const pairs = query.split("&");
		if (pairs.length !== POSTCARD_KEYS.length) return null;
		const values = Object.create(null);
		for (const pair of pairs) {
			const separator = pair.indexOf("=");
			if (separator < 0) return null;
			const key = pair.slice(0, separator);
			const value = pair.slice(separator + 1);
			if (!POSTCARD_KEYS.includes(key) || Object.hasOwn(values, key)) return null;
			values[key] = value;
		}
		if (!POSTCARD_KEYS.every((key) => Object.hasOwn(values, key)) || values.v !== "1") return null;
		let alias;
		try {
			alias = decodeURIComponent(values.a);
		} catch {
			return null;
		}
		if (!validAlias(alias) || !validDay(values.d)) return null;
		if (!/^\d+$/.test(values.p) || !/^\d+$/.test(values.c) || !/^\d+$/.test(values.k) ||
			! /^(?:\d+)(?:\.\d{1,3})?$/.test(values.m) || !/^[012]{8}$/.test(values.s)) return null;
		const stamps = Array.from(values.s, (digit) => STAMP_POINTS[digit]);
		const card = { day: values.d, alias, points: Number(values.p), centered: Number(values.c), caught: Number(values.k),
			distance: Number(values.m), stamps };
		return validPostcard(card) ? card : null;
	}

	function postcardUrl(config, base, card) {
		const site = config && config.siteUrl ? config.siteUrl : base;
		return String(site).replace(/\/+$/, "") + "/postcard.html#" + encodePostcard(card);
	}

	function qrRows(text) {
		let encoder;
		if (typeof qrcodegen !== "undefined") encoder = qrcodegen;
		else if (typeof module !== "undefined" && module.exports) encoder = require("./qrcodegen.js");
		else throw new Error("QR encoder is unavailable");
		const code = encoder.QrCode.encodeText(text, encoder.QrCode.Ecc.MEDIUM);
		return Array.from({ length: code.size }, (_, y) =>
			Array.from({ length: code.size }, (_, x) => code.getModule(x, y) ? "1" : "0").join("")
		);
	}

	const api = { parseConfig, rankRows, rankLine, validScore, isTopTen, cleanInitials, initialsAlias, checkPin,
		encodePostcard, decodePostcard, postcardUrl, qrRows };
	if (typeof module !== "undefined" && module.exports) module.exports = api;
	else if (typeof window !== "undefined") window.GullpostLogic = api;
})();