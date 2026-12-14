(() => {
	"use strict";
	const dayLabel = document.getElementById("day");
	const body = document.getElementById("standings");
	const status = document.getElementById("status");
	const confirm = document.getElementById("confirm");
	let renderKey = "";
	let renderedDay;
	let pending = false;
	let resetDay;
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
					item.append(...[row.rank,row.alias,row.points,row.centered,row.caught].map(tableCell));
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
		confirm.returnValue = "";
		confirm.showModal();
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
	} else {
		reset.remove();
		confirm.remove();
	}
	document.getElementById("route").textContent = GullpostBoard.COURSE;
	GullpostBoard.subscribe(refresh);
	window.addEventListener("pageshow", refresh);
	window.addEventListener("focus", refresh);
	document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
	setInterval(refresh,500);
	refresh();
})();
