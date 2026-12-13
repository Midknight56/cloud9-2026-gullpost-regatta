(() => {
	"use strict";
	const dayLabel = document.getElementById("day");
	const body = document.getElementById("standings");
	const status = document.getElementById("status");
	const confirm = document.getElementById("confirm");
	let renderKey = "";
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
		const day = GullpostBoard.localDay();
		dayLabel.textContent = day;
		try {
			const rows = await GullpostBoard.readBoard(day);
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
			status.className = "";
			const note = rows.length === 1 ? "1 completed mail run today"
				: rows.length ? rows.length + " completed mail runs today" : "No completed mail runs today.";
			if (status.textContent !== note) status.textContent = note;
		} catch {
			renderKey = "";
			body.replaceChildren();
			status.className = "error";
			status.textContent = "The local score store is unavailable. The game can still be played with temporary scores.";
		} finally {
			pending = false;
		}
	}

	const reset = document.getElementById("reset");
	reset.hidden = new URLSearchParams(location.search).get("operator") !== "1";
	reset.addEventListener("click", () => {
		resetDay = GullpostBoard.localDay();
		confirm.returnValue = "";
		confirm.showModal();
	});
	confirm.addEventListener("close", async () => {
		if (confirm.returnValue !== "reset") return;
		try {
			await GullpostBoard.clearDay(resetDay);
			await refresh();
		} catch {
			status.className = "error";
			status.textContent = "The board could not be cleared.";
		}
	});
	document.getElementById("route").textContent = GullpostBoard.COURSE;
	GullpostBoard.subscribe(refresh);
	window.addEventListener("focus", refresh);
	document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
	setInterval(refresh,500);
	GullpostBoard.expire().catch(() => {});
	refresh();
})();
