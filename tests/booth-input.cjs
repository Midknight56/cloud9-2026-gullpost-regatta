"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(process.argv[2] || path.join(__dirname,"..","booth","launch.js"),"utf8");

function fixture() {
	const commands = [];
	const button = Object.assign(new EventTarget(), { setPointerCapture() {} });
	const window = new EventTarget();
	const document = new EventTarget();
	// The game's picture and the dock under it. On a small screen the dock hands a finger on to the picture.
	const canvas = new EventTarget();
	const dock = new EventTarget();
	const picture = [];
	let turnPhase = "";
	for (const kind of ["mouseover","mousedown","mouseleave"]) canvas.addEventListener(kind,(input) => picture.push(kind + " " + input.clientX + "," + input.clientY));
	for (const kind of ["mousemove","mouseup"]) window.addEventListener(kind,(input) => picture.push(kind + " " + input.clientX + "," + input.clientY));
	document.body = { dataset:{} };
	const commandsRow = { dataset:{}, replaceChildren(...buttons) { this.buttons = buttons; } };
	const boardLink = { href:"board.html", focused:0, focus() { this.focused += 1; }, scrollIntoView() {} };
	const readout = {};
	const tabs = { opened:[], next:null };
	window.open = (address) => { tabs.opened.push(address); return tabs.next; };
	document.getElementById = (id) => {
		if (id === "mobile-tap") return button;
		if (id === "mobile-actions") return commandsRow;
		if (id === "board-link") return boardLink;
		if (id === "mobile-readout") return readout;
		if (id === "canvas") return canvas;
		if (id === "dock") return dock;
		// The initials bar is a form with an input and buttons. A bare event target is enough for this fixture.
		if (id === "initials" || id === "initials-input" || id === "initials-skip") return Object.assign(new EventTarget(), { hidden:true, value:"", contains:() => false });
		return {};
	};
	document.createElement = () => new EventTarget();
	vm.runInNewContext(source, {
		Element: class Element {}, MouseEvent: class MouseEvent extends Event { constructor(type,init) { super(type); Object.assign(this,init); } },
		GullpostLogic:{ cleanInitials:(value) => String(value) }, GullpostBoard:{}, performance, setTimeout, clearTimeout, setInterval, clearInterval,
		window, document, location:{ protocol:"file:" },
		Gullpost:{ receive:(command) => commands.push(command), state:() => ({ phase:turnPhase, run:"" }) }
	});
	function event(target,type,properties = {}) {
		const input = Object.assign(new Event(type,{ cancelable:true }),properties);
		target.dispatchEvent(input);
		return input;
	}
	return {
		commands, window, document, picture, button, boardLink, readout, tabs,
		labels:() => commandsRow.buttons.map((item) => item.textContent),
		panel:(phase,panel) => event(document,"gullpost:state",{ detail:{ phase,panel,label:"" } }),
		turn:(phase) => { turnPhase = phase; },
		finger:(type) => event(["pointerdown","click"].includes(type) ? dock : window,type,{ button:0,clientX:7,clientY:9 }),
		action:(label) => commandsRow.buttons.find((item) => item.textContent === label),
		event,
		pointer:(type,id) => event(button,type,{ pointerId:id,button:0 }),
		key:(type,key,repeat = false) => event(type === "keydown" ? button : window,type,{
			key, code:key === " " ? "Space" : "Enter", repeat
		}),
		click:(detail) => event(button,"click",{ detail }),
		phase:(phase) => event(document,"gullpost:state",{ detail:{ phase,panel:"",label:"" } })
	};
}

const tests = [
	["floating links", ({document, phase}) => {
		for (const state of ["attract","cue","play","paused","results"]) {
			phase(state);
			assert.equal(document.body.dataset.busy, String(!["attract","paused"].includes(state)));
		}
	}],
	["the scoreboard button opens the board", ({document,event,boardLink,tabs}) => {
		tabs.next = { opener:1 };
		assert.equal(event(document,"gullpost:board").defaultPrevented,true);
		assert.deepEqual(tabs.opened,["board.html"]);
		assert.equal(tabs.next.opener,null);
		assert.equal(boardLink.focused,0);
		// A browser that opens no tab: the link at the top takes the focus.
		tabs.next = null;
		assert.equal(event(document,"gullpost:board").defaultPrevented,false);
		assert.equal(boardLink.focused,1);
	}],
	["the big phone button is there only when it does something", ({phase,panel,button}) => {
		for (const state of ["attract","cue","play","results"]) {
			phase(state);
			assert.equal(button.hidden,false,state);
		}
		phase("paused");
		assert.equal(button.hidden,true,"paused");
		panel("attract","settings");
		assert.equal(button.hidden,true,"settings");
	}],
	["a paused phone can end the turn", ({phase,panel,labels,action,event,readout,commands}) => {
		phase("paused");
		assert.deepEqual(labels(),["Resume practice","Fresh turn","End turn"]);
		event(action("End turn"),"click",{ detail:1 });
		panel("paused","confirm");
		assert.deepEqual(labels(),["End this turn","Back"]);
		assert.equal(readout.textContent,"The current postcard will be discarded.");
		event(action("End this turn"),"click",{ detail:1 });
		assert.deepEqual(commands,["quit","confirm"]);
	}],
	["overlapping pointers", ({pointer,commands}) => {
		pointer("pointerdown",1);
		pointer("pointerdown",2);
		pointer("pointerup",2);
		pointer("lostpointercapture",2);
		pointer("pointerdown",3);
		pointer("pointerup",3);
		assert.deepEqual(commands,["down"]);
		pointer("pointerup",1);
		pointer("pointerdown",4);
		pointer("pointercancel",4);
		assert.deepEqual(commands,["down","up","down","up"]);
	}],
	["release the first pointer", ({pointer,commands}) => {
		pointer("pointerdown",1);
		pointer("pointerdown",2);
		pointer("pointerup",1);
		pointer("pointerdown",3);
		pointer("pointercancel",3);
		assert.deepEqual(commands,["down"]);
		pointer("pointerup",2);
		assert.deepEqual(commands,["down","up"]);
	}],
	["mixed keyboard and pointer", ({key,pointer,click,commands}) => {
		key("keydown","Enter");
		pointer("pointerdown",2);
		key("keyup","Enter");
		click(0);
		assert.deepEqual(commands,["down"]);
		pointer("lostpointercapture",2);
		click(1);
		click(0);
		assert.deepEqual(commands,["down","up","down","up"]);
	}],
	["click-only activation", ({click,commands}) => {
		click(1);
		click(0);
		assert.deepEqual(commands,["down","up"]);
	}],
	["finger on the picture outside a turn", ({turn,finger,picture}) => {
		turn("attract");
		finger("pointerdown");
		finger("pointerup");
		assert.deepEqual(picture,[]);
		finger("click");
		assert.deepEqual(picture,["mouseover 7,9","mousemove 7,9","mousedown 7,9","mouseup 7,9","mouseleave 7,9"]);
	}],
	["swipe on the picture", ({turn,finger,picture}) => {
		turn("attract");
		finger("pointerdown");
		finger("pointercancel");
		finger("click");
		assert.deepEqual(picture,[]);
	}],
	["finger on the picture in a turn", ({turn,finger,picture}) => {
		turn("play");
		finger("pointerdown");
		assert.deepEqual(picture,["mouseover 7,9","mousemove 7,9","mousedown 7,9"]);
		finger("pointerup");
		// The last drop ends the turn before the click comes. That click must not start the next turn.
		turn("results");
		finger("click");
		assert.deepEqual(picture,["mouseover 7,9","mousemove 7,9","mousedown 7,9","mouseup 7,9","mouseleave 7,9"]);
	}]
];

for (const keyName of ["Enter"," "]) {
	tests.push(["repeat " + (keyName === " " ? "Space" : keyName), ({key,commands}) => {
		assert.equal(key("keydown",keyName).defaultPrevented,true);
		assert.equal(key("keydown",keyName,true).defaultPrevented,true);
		assert.deepEqual(commands,["down"]);
		key("keyup",keyName);
		key("keydown",keyName);
		key("keyup",keyName);
		assert.deepEqual(commands,["down","up","down","up"]);
	}]);
}
for (const [label,command,state] of [
	["Fresh turn","restart","paused"], ["Resume practice","resume","paused"], ["Practice","practice","attract"]
]) {
	for (const keyName of ["Enter"," "]) {
		tests.push([label + " held " + (keyName === " " ? "Space" : keyName), ({action,event,phase,pointer,key,commands}) => {
			phase(state);
			const button = action(label);
			const input = { key:keyName, code:keyName === " " ? "Space" : "Enter" };
			// Enter normally generates a click before keyup, even if the button then disappears.
			if (!event(button,"keydown",input).defaultPrevented && keyName === "Enter") event(button,"click",{ detail:0 });
			phase("cue");
			phase("play");
			pointer("pointerdown",2);
			pointer("pointerup",2);
			assert.deepEqual(commands,[command+"-down"]);
			key("keyup",keyName);
			pointer("pointerdown",3);
			pointer("pointerup",3);
			assert.deepEqual(commands,[command+"-down","up","down","up"]);
		}]);
	}
	tests.push([label + " click-only activation", ({action,event,phase,commands}) => {
		phase(state);
		event(action(label),"click",{ detail:0 });
		assert.deepEqual(commands,[command]);
	}]);
}
for (const state of ["blur","attract","paused","results"]) {
	tests.push(["clear on " + state, ({pointer,phase,window,commands}) => {
		pointer("pointerdown",1);
		if (state === "blur") window.dispatchEvent(new Event("blur"));
		else phase(state);
		pointer("pointerdown",2);
		pointer("lostpointercapture",1);
		pointer("pointerup",2);
		assert.deepEqual(commands,["down","down","up"]);
	}]);
}

for (const [name,run] of tests) {
	run(fixture());
	console.log("PASS",name);
}
console.log(tests.length + " portrait host checks passed");
