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
	document.body = { dataset:{} };
	const commandsRow = { dataset:{}, replaceChildren(...buttons) { this.buttons = buttons; } };
	document.getElementById = (id) => {
		if (id === "mobile-tap") return button;
		if (id === "mobile-actions") return commandsRow;
		// The initials bar is a form with an input and buttons. A bare event target is enough for this fixture.
		if (id === "initials" || id === "initials-input" || id === "initials-skip") return Object.assign(new EventTarget(), { hidden:true, value:"", contains:() => false });
		return {};
	};
	document.createElement = () => new EventTarget();
	vm.runInNewContext(source, {
		Element: class Element {}, GullpostLogic:{ cleanInitials:(value) => String(value) }, GullpostBoard:{}, performance, setTimeout, clearTimeout, setInterval, clearInterval,
		window, document, location:{ protocol:"file:" },
		Gullpost:{ receive:(command) => commands.push(command), state:() => ({ phase:"", run:"" }) }
	});
	function event(target,type,properties = {}) {
		const input = Object.assign(new Event(type,{ cancelable:true }),properties);
		target.dispatchEvent(input);
		return input;
	}
	return {
		commands, window, document,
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
