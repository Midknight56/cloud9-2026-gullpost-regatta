(() => {
	"use strict";
	const canvas = document.getElementById("canvas");
	const loader = document.getElementById("loader");
	const progress = document.getElementById("progress");
	const progressCopy = document.getElementById("progress-copy");
	const mobileReadout = document.getElementById("mobile-readout");
	const mobileTap = document.getElementById("mobile-tap");
	const initials = document.getElementById("initials");
	const initialsInput = document.getElementById("initials-input");
	const initialsCountdown = document.getElementById("initials-countdown");
	let desktopBounds = "";
	const heldInputs = new Set();
	const commandsRow = document.getElementById("mobile-actions");
	let initialsRun = "";
	let offeredRun = "";
	let initialsDeadline = 0;
	let initialsTimer = 0;
	let countdownTimer = 0;

	function isInitialsEvent(event) {
		return event.target instanceof Element && Boolean(event.target.closest("#initials"));
	}

	window.addEventListener("keydown", (event) => {
		if (!isInitialsEvent(event)) return;
		heldInputs.clear();
		event.stopImmediatePropagation();
		if (event.key !== " " && event.key !== "Enter") return;
		event.preventDefault();
		if (event.repeat || event.isComposing) return;
		if (event.target === initialsInput) {
			if (event.key === "Enter") initials.requestSubmit();
			return;
		}
		if (event.target.tagName === "BUTTON") event.target.click();
	}, true);

	function hideInitials() {
		clearTimeout(initialsTimer);
		clearInterval(countdownTimer);
		initialsTimer = 0;
		countdownTimer = 0;
		initialsRun = "";
		const restoreFocus = initials.contains(document.activeElement);
		initials.hidden = true;
		if (restoreFocus && !document.hidden) canvas.focus({ preventScroll: true });
	}

	function showInitials(run) {
		if (!run || offeredRun === run) return;
		hideInitials();
		offeredRun = run;
		initialsRun = run;
		initialsInput.value = "";
		initialsDeadline = performance.now() + 10000;
		initialsCountdown.textContent = "10";
		initials.hidden = false;
		initialsTimer = setTimeout(hideInitials, 10000);
		countdownTimer = setInterval(() => {
			initialsCountdown.textContent = String(Math.max(0, Math.ceil((initialsDeadline - performance.now()) / 1000)));
		}, 100);
	}

	async function offerInitials() {
		const state = Gullpost.state();
		if (state.phase !== "results") {
			hideInitials();
			return;
		}
		if (!state.run || offeredRun === state.run) return;
		try {
			// The score is on the board of the day the run began, also when it ends after midnight.
			const rows = await GullpostBoard.readBoard(state.run.split("/")[3]);
			if (Gullpost.state().phase === "results" && Gullpost.state().run === state.run &&
				GullpostLogic.isTopTen(rows, state.run)) showInitials(state.run);
		} catch {
			// Temporary scores cannot be added to the daily board.
		}
	}

	initialsInput.addEventListener("input", () => {
		const clean = GullpostLogic.cleanInitials(initialsInput.value);
		if (initialsInput.value !== clean) initialsInput.value = clean;
	});
	initials.addEventListener("submit", async (event) => {
		event.preventDefault();
		if (await Gullpost.saveInitials(initialsRun, initialsInput.value)) hideInitials();
	});
	document.getElementById("initials-skip").addEventListener("click", hideInitials);
	document.addEventListener("gullpost:start", hideInitials);
	document.addEventListener("gullpost:saved", offerInitials);
	document.addEventListener("gullpost:state", ({ detail: state }) => {
		if (state.phase === "results") void offerInitials();
		else hideInitials();
	});
	document.addEventListener("visibilitychange", () => { if (document.hidden) hideInitials(); });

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

	document.addEventListener("gullpost:board", (event) => {
		const link = document.getElementById("board-link");
		const board = window.open(link.href,"_blank");
		if (board) {
			board.opener = null;
			event.preventDefault();
			return;
		}
		// The browser opens no tab, for example after a press on a controller. The link takes the focus.
		document.body.dataset.busy = "false";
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
		document.body.dataset.busy = String(Boolean(state.panel) || !["attract","paused"].includes(state.phase));
		const phaseLabels = { attract: "Tap to play", cue: "Ferry approaching", play: "Drop mailbag",
			results: "Next guest", paused: "Paused" };
		mobileReadout.textContent = state.label;
		mobileTap.textContent = phaseLabels[state.phase];
		// The big button is there only when it does something.
		mobileTap.hidden = mobileTap.disabled = state.phase === "paused" || state.panel !== "";
		// Match the game's input reset when a turn ends or is interrupted.
		if (["paused", "results", "attract"].includes(state.phase)) heldInputs.clear();
		if (state.panel === "help") {
			mobileReadout.textContent = `One tap drops one bag. Tap while it swings toward the ferry. The yellow hatch earns 100, the ${state.contrast ? "white" : "green"} deck 60.`;
		}
		if (state.panel === "settings") {
			mobileReadout.textContent = "Booth widens the last four ferries.";
			buttons([[state.audio ? "Sound on" : "Sound off", "sound"],
				[(state.music ? "Music on" : "Music off") + (state.audio ? "" : " (muted)"), "music"],
				[state.motion ? "Motion reduced" : "Motion full", "motion"],
				[state.contrast ? "High contrast" : "Standard contrast", "contrast"],
				["Difficulty  ·  " + (state.difficulty === "booth" ? "Booth" : "Pro"), "difficulty"],
				["Credits", "credits"], ["Back", "back"]]);
		} else if (state.panel === "confirm") {
			mobileReadout.textContent = "The current postcard will be discarded.";
			buttons([["End this turn", "confirm"], ["Back", "back"]]);
		} else if (state.panel) {
			if (state.panel === "credits") mobileReadout.textContent = "Original music and cues. Pictures made for this project. See the booth guide for credits.";
			buttons([["Back", "back"]]);
		} else if (state.phase === "attract" || state.phase === "results") {
			buttons([["Practice", "practice"], ["How to play", "help"], ["Settings", "settings"]]);
		} else if (state.phase === "paused") {
			buttons([["Resume practice", "resume"], ["Fresh turn", "restart"], ["End turn", "quit"]]);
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
	window.addEventListener("keyup", (event) => {
		if (isInitialsEvent(event)) {
			event.stopImmediatePropagation();
			return;
		}
		release(event.code || event.key);
	}, true);
	mobileTap.addEventListener("click", (event) => {
		// Retain click-only activation for assistive technology.
		if (event.detail > 0 || heldInputs.size) return;
		Gullpost.receive("down");
		Gullpost.receive("up");
	});
	window.addEventListener("blur", () => heldInputs.clear());

	// On a small screen the picture itself takes no finger (site.css), so a swipe on it scrolls the page. The dock under it hands a
	// tap on as a click at the same point: in a turn when the finger lands, because the moment counts, else when it lifts.
	const dock = document.getElementById("dock");
	const inTurn = (phase) => phase === "cue" || phase === "play";
	let touchedPhase = "";
	function handOn(event, ...kinds) {
		for (const kind of kinds) {
			const target = kind === "mousemove" || kind === "mouseup" ? window : canvas;
			target.dispatchEvent(new MouseEvent(kind, { clientX: event.clientX, clientY: event.clientY }));
		}
	}
	dock.addEventListener("pointerdown", (event) => {
		if (event.target !== dock || event.button !== 0) return;
		touchedPhase = Gullpost.state().phase;
		if (inTurn(touchedPhase)) handOn(event, "mouseover", "mousemove", "mousedown");
	});
	for (const kind of ["pointerup", "pointercancel"]) {
		window.addEventListener(kind, (event) => {
			if (inTurn(touchedPhase)) handOn(event, "mouseup", "mouseleave");
			// The click that follows the last drop of a turn must not start the next one.
			if (kind === "pointercancel" || inTurn(touchedPhase)) touchedPhase = "";
		});
	}
	dock.addEventListener("click", (event) => {
		if (event.target !== dock || !touchedPhase) return;
		touchedPhase = "";
		handOn(event, "mouseover", "mousemove", "mousedown", "mouseup", "mouseleave");
	});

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
