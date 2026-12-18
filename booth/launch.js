(() => {
	"use strict";
	const canvas = document.getElementById("canvas");
	const loader = document.getElementById("loader");
	const progress = document.getElementById("progress");
	const progressCopy = document.getElementById("progress-copy");
	const mobileReadout = document.getElementById("mobile-readout");
	const mobileTap = document.getElementById("mobile-tap");
	let desktopBounds = "";
	const heldInputs = new Set();
	const commandsRow = document.getElementById("mobile-actions");

	function resize() {
		const bounds = canvas.getBoundingClientRect();
		const ratio = Math.min(2, window.devicePixelRatio || 1);
		const width = Math.max(1, Math.round(bounds.width * ratio));
		const height = Math.max(1, Math.round(bounds.height * ratio));
		const requested = width + "x" + height;
		if (desktopBounds !== requested) {
			desktopBounds = requested;
			canvas.width = width;
			canvas.height = height;
		}
	}

	function unavailable(reason) {
		progress.hidden = true;
		progressCopy.textContent = reason;
		document.getElementById("recovery").hidden = false;
	}

	document.addEventListener("gullpost:lease", ({ detail }) => {
		const note = document.getElementById("lease-status");
		const messages = {
			active: "",
			spectator: "Spectator window · play in the first game window.",
			temporary: "Scores are temporary · local storage is unavailable."
		};
		note.textContent = messages[detail] || "";
		note.className = detail === "temporary" ? "error" : "";
	});

	document.addEventListener("gullpost:board", () => {
		const link = document.getElementById("board-link");
		link.focus({ preventScroll: true });
		link.scrollIntoView({ block: "nearest" });
	});

	function buttons(choices) {
		const identity = JSON.stringify(choices);
		if (commandsRow.dataset.choices === identity) return;
		commandsRow.dataset.choices = identity;
		commandsRow.replaceChildren(...choices.map(([label, command]) => {
			const button = document.createElement("button");
			button.type = "button";
			button.textContent = label;
			const startsTurn = ["practice","resume","restart"].includes(command);
			if (startsTurn) bindStartKey(button,command + "-down");
			button.addEventListener("click", () => {
				// Pointer clicks arrive after release. Click-only activation needs no keyup.
				if (!startsTurn || !heldInputs.size) Gullpost.receive(command);
			});
			return button;
		}));
	}

	document.addEventListener("gullpost:state", ({ detail: state }) => {
		const phaseLabels = { attract: "Tap to play", cue: "Ferry approaching", play: "Drop mailbag",
			results: "Next guest", paused: "Paused" };
		mobileReadout.textContent = state.label;
		mobileTap.textContent = phaseLabels[state.phase];
		mobileTap.disabled = state.phase === "paused" || state.panel !== "";
		// Match the game's input reset when a turn ends or is interrupted.
		if (["paused", "results", "attract"].includes(state.phase)) heldInputs.clear();
		if (state.panel === "help") {
			mobileReadout.textContent = "Release the start control. Tap again to drop the swinging bag. Lead the moving hatch. The hatch earns 100, the deck 60.";
		}
		if (state.panel === "settings") {
			mobileReadout.textContent = "Booth widens the last four ferries.";
			buttons([[state.audio ? "Sound on" : "Sound off", "sound"],
				[(state.music ? "Music on" : "Music off") + (state.audio ? "" : " (muted)"), "music"],
				[state.motion ? "Motion reduced" : "Motion full", "motion"],
				[state.contrast ? "High contrast" : "Standard contrast", "contrast"],
				["Difficulty  ·  " + (state.difficulty === "booth" ? "Booth" : "Pro"), "difficulty"],
				["Credits", "credits"], ["Back", "back"]]);
		} else if (state.panel) {
			if (state.panel === "credits") mobileReadout.textContent = "Original music and cues. The vector art was drawn for this game. See the booth guide for credits.";
			buttons([["Back", "back"]]);
		} else if (state.phase === "attract" || state.phase === "results") {
			buttons([["Practice", "practice"], ["How to play", "help"], ["Settings", "settings"]]);
		} else if (state.phase === "paused") {
			buttons([["Resume practice", "resume"], ["Fresh turn", "restart"]]);
		} else {
			buttons([["Pause", "pause"]]);
		}
		document.getElementById("game-status").textContent = mobileReadout.textContent;
	});

	function press(input, command = "down") {
		if (heldInputs.has(input)) return;
		heldInputs.add(input);
		if (heldInputs.size === 1) Gullpost.receive(command);
	}

	function release(input) {
		if (heldInputs.delete(input) && heldInputs.size === 0) Gullpost.receive("up");
	}

	mobileTap.addEventListener("pointerdown", (event) => {
		if (event.button !== 0) return;
		mobileTap.setPointerCapture(event.pointerId);
		press(event.pointerId);
	});
	for (const kind of ["pointerup", "pointercancel", "lostpointercapture"]) {
		mobileTap.addEventListener(kind, (event) => release(event.pointerId));
	}
	function bindStartKey(button, command) {
		button.addEventListener("keydown", (event) => {
			if (event.key !== "Enter" && event.key !== " ") return;
			event.preventDefault();
			if (!event.repeat) press(event.code || event.key,command);
		});
	}
	bindStartKey(mobileTap,"down");
	// The action row is replaced when a turn starts, so keyup can land elsewhere.
	window.addEventListener("keyup", (event) => release(event.code || event.key));
	mobileTap.addEventListener("click", (event) => {
		// Retain click-only activation for assistive technology.
		if (event.detail > 0 || heldInputs.size) return;
		Gullpost.receive("down");
		Gullpost.receive("up");
	});
	window.addEventListener("blur", () => heldInputs.clear());

	if (location.protocol === "file:") {
		unavailable("Open this folder through the local booth server.");
		return;
	}
	if (!Engine.isWebGLAvailable(2)) {
		unavailable("WebGL 2 is unavailable here.");
		return;
	}
	canvas.hidden = false;
	resize();
	canvas.hidden = true;
	const { engine, godotConfig } = window.gullpostExport;
	godotConfig.canvas = canvas;
	godotConfig.onProgress = (current, total) => {
		if (total > 0) {
			progress.max = total;
			progress.value = current;
		}
	};
	engine.startGame(godotConfig).then(() => {
		loader.hidden = true;
		canvas.hidden = false;
		document.getElementById("mobile-controls").hidden = false;
		new ResizeObserver(resize).observe(document.getElementById("dock"));
		resize();
		canvas.focus({ preventScroll: true });
	}).catch((error) => {
		unavailable("The harbor could not load. " + String(error.message || error));
	});
})();
