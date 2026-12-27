(() => {
	"use strict";
	const card = GullpostLogic.decodePostcard(location.hash);
	if (!card) {
		const message = document.createElement("p");
		message.textContent = "This postcard link is not valid.";
		document.body.replaceChildren(message);
		return;
	}

	const ferries = ["Breakwater", "Old Lantern", "Sunward Shoal", "East Lock", "Salt Wharf", "Tern Channel", "Signal Point", "Outer Light"];
	const main = document.getElementById("postcard");
	const config = GullpostLogic.parseConfig({});
	document.documentElement.style.setProperty("--gold", config.accent);
	async function render() {
		let booth = config;
		try {
			const response = await fetch("booth.json", { cache: "no-store" });
			if (response.ok) booth = GullpostLogic.parseConfig(await response.json());
		} catch {
			// The postcard remains readable with the built in booth name.
		}
		document.documentElement.style.setProperty("--gold", booth.accent);
		document.getElementById("postcard-name").textContent = booth.name;
		document.getElementById("postcard-alias").textContent = card.alias;
		document.getElementById("postcard-day").textContent = card.day;
		document.getElementById("postcard-points").textContent = String(card.points);
		document.getElementById("postcard-centered").textContent = String(card.centered);
		document.getElementById("postcard-caught").textContent = String(card.caught);
		document.getElementById("postcard-precision").textContent = Math.round(card.distance).toLocaleString("en");
		const stamps = document.getElementById("postcard-stamps");
		stamps.replaceChildren(...card.stamps.map((points, index) => {
			const kind = points === 100 ? "sealed" : points === 60 ? "caught" : "missed";
			const label = kind[0].toUpperCase() + kind.slice(1);
			const item = document.createElement("li");
			item.className = "stamp stamp-" + kind;
			const mark = document.createElement("span");
			mark.className = "stamp-mark";
			mark.textContent = points === 0 ? "0" : String(points);
			const status = document.createElement("span");
			status.className = "stamp-label";
			status.textContent = label;
			const ferry = document.createElement("span");
			ferry.className = "stamp-ferry";
			ferry.textContent = ferries[index];
			const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
			icon.setAttribute("aria-hidden", "true");
			const use = document.createElementNS(icon.namespaceURI, "use");
			use.setAttribute("href", "#stop-" + index);
			icon.append(use);
			item.append(icon, mark, status, ferry);
			return item;
		}));
		main.hidden = false;
	}
	void render();
})();