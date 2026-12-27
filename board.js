(() => {
	"use strict";
	const dayLabel = document.getElementById("day");
	const body = document.getElementById("standings");
	const status = document.getElementById("status");
	const confirm = document.getElementById("confirm");
	const pinDialog = document.getElementById("pin");
	let renderKey = "";
	let renderedDay;
	let pending = false;
	let resetDay;
	let pinState = { wrong: 0, lockedUntil: 0 };
	function applyConfig(value = JSON.parse(Gullpost.config())) {
		document.getElementById("booth-name").textContent = value.name;
		const scoreToBeat = document.getElementById("score-to-beat");
		scoreToBeat.hidden = value.scoreToBeat === null;
		scoreToBeat.textContent = value.scoreToBeat === null ? "" : "Score to beat " + value.scoreToBeat;
		const logo = document.getElementById("logo");
		if (logo && value.logo) {
			if (logo.getAttribute("src") !== value.logo) logo.src = value.logo;
			logo.hidden = false;
			logo.onerror = () => logo.remove();
		} else if (logo) {
			logo.hidden = true;
			logo.removeAttribute("src");
		}
	}
	applyConfig();
	document.addEventListener("gullpost:config", ({ detail }) => applyConfig(detail));
	const tableCell = (value) => {
		const cell = document.createElement("td");
		cell.textContent = value;
		return cell;
	};

	async function refresh() {
		if (pending) return;
		pending = true;
		void GullpostBoard.maintain();
		const day = GullpostBoard.localDay();
		try {
			const rows = await GullpostBoard.readBoard(day);
			if (day !== GullpostBoard.localDay()) return;
			const top = rows.slice(0,10);
			const key = JSON.stringify(top);
			if (renderKey !== key) {
				renderKey = key;
				body.replaceChildren(...top.map((row) => {
					const item = document.createElement("tr");
					const precision = Number.isFinite(row.distance) ? Math.round(row.distance).toLocaleString("en") : "—";
					const cells = [row.rank, row.alias, row.points, precision, row.centered, row.caught].map((value, index) => {
						const cell = tableCell(value);
						if (index === 0) {
							const badge = row.rank === 1 ? "gold" : row.rank === 2 ? "silver" : row.rank === 3 ? "bronze" : "plain";
							cell.className = "rank-badge rank-" + badge;
						} else if (index === 2) {
							const score = document.createElement("span");
							score.className = "jelly";
							score.textContent = value;
							cell.replaceChildren(score);
						}
						return cell;
					});
					item.append(...cells);
					return item;
				}));
			}
			dayLabel.textContent = day;
			renderedDay = day;
			status.className = "";
			const note = rows.length === 1 ? "1 completed mail run today"
				: rows.length ? rows.length + " completed mail runs today" : "No completed mail runs today.";
			if (status.textContent !== note) status.textContent = note;
		} catch {
			renderedDay = undefined;
			dayLabel.textContent = "—";
			renderKey = "";
			body.replaceChildren();
			status.className = "error";
			status.textContent = "The local score store is unavailable. The game can still be played with temporary scores.";
		} finally {
			pending = false;
		}
	}

	const reset = document.getElementById("reset");
	const resetNote = document.getElementById("reset-note");
	const pinInput = document.getElementById("pin-input");
	const pinNote = document.getElementById("pin-note");
	function askAgain() {
		resetNote.textContent = "The booth day changed. Review the new standings and reset again if needed.";
		resetNote.hidden = false;
	}
	function requestReset() {
		if (renderedDay !== GullpostBoard.localDay()) {
			if (renderedDay) askAgain();
			void refresh();
			return;
		}
		resetNote.hidden = true;
		resetDay = renderedDay;
		pinInput.value = "";
		pinNote.textContent = JSON.parse(Gullpost.config()).pin ? "Enter the staff PIN." :
			"Set a staff PIN in booth.json to reset the board.";
		pinDialog.showModal();
		if (JSON.parse(Gullpost.config()).pin) pinInput.focus();
	}
	function checkStaffPin(event) {
		event.preventDefault();
		const result = GullpostLogic.checkPin(pinInput.value, JSON.parse(Gullpost.config()), pinState, Date.now());
		pinState = result.state;
		if (result.ok) {
			pinDialog.close();
			confirm.returnValue = "";
			confirm.showModal();
			return;
		}
		if (result.reason === "no-pin") {
			pinNote.textContent = "Set a staff PIN in booth.json to reset the board.";
		} else if (result.reason === "locked" || pinState.lockedUntil > Date.now()) {
			pinNote.textContent = "Too many tries. Wait 30 seconds.";
		} else {
			pinNote.textContent = "That PIN is not right.";
		}
	}
	async function confirmReset() {
		if (confirm.returnValue !== "reset") return;
		try {
			if (resetDay !== GullpostBoard.localDay() || !(await GullpostBoard.clearDay(resetDay))) {
				askAgain();
			}
			await refresh();
		} catch {
			resetNote.textContent = "The board could not be cleared.";
			resetNote.hidden = false;
		}
	}
	if (GullpostBoard.clearDay) {
		reset.hidden = false;
		reset.addEventListener("click", requestReset);
		confirm.addEventListener("close", confirmReset);
		document.getElementById("pin-form").addEventListener("submit", checkStaffPin);
		document.getElementById("pin-cancel").addEventListener("click", () => pinDialog.close());
	} else {
		reset.remove();
		confirm.remove();
		pinDialog.remove();
	}
	document.getElementById("route").textContent = GullpostBoard.COURSE;
	GullpostBoard.subscribe(refresh);
	window.addEventListener("pageshow", refresh);
	window.addEventListener("focus", refresh);
	document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
	setInterval(refresh,500);
	refresh();
})();
