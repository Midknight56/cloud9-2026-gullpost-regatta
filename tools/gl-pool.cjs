"use strict";

// Only the single-thread Godot 4.7.2 Web template packaged with this game.
// Do not modify the installation, the Wasm file or an arbitrary JS path.
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync, lstatSync, realpathSync } = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const release = path.join(root,"dist","gullpost-0.3.0","index.js");
const original = "33c94cb3175f3333b82e2a3be5e8e86f77986f0aa2042b1631f6367a4e5bb6ba";
const digest = data => createHash("sha256").update(data).digest("hex");
const marker = "getNewId:table=>{const free=GL.gullpostPools.get(table);";

// A table owns its own free names. Never infer a free ID from a gap in a
// sparse table. The global counter remains the source of all unused names.
const pool = [
	"gullpostPools:new WeakMap(),",
	"gullpostRelease:(table,id,object)=>{",
	"if(table!==GL.buffers&&table!==GL.vaos&&table!==GL.syncs)return;",
	"if(!Number.isInteger(id)||id<=0||id>=GL.counter||!object||table[id]!==object)return;",
	"table[id]=null;",
	"let free=GL.gullpostPools.get(table);",
	"if(!free){free=[];GL.gullpostPools.set(table,free)}",
	"free.push(id)},",
	marker,
	"while(free&&free.length){const slot=free.pop();if(table[slot]===null)return slot}"
].join("");

const edits = [
	["getNewId:table=>{var ret=GL.counter++;", pool+"var ret=GL.counter++;"],
	["GLctx.deleteBuffer(buffer);buffer.name=0;GL.buffers[id]=null;",
	 "GLctx.deleteBuffer(buffer);buffer.name=0;GL.gullpostRelease(GL.buffers,id,buffer);"],
	["GLctx.deleteVertexArray(GL.vaos[id]);GL.vaos[id]=null",
	 "var vao=GL.vaos[id];if(!vao)continue;GLctx.deleteVertexArray(vao);GL.gullpostRelease(GL.vaos,id,vao)"],
	["GLctx.deleteSync(sync);sync.name=0;GL.syncs[id]=null",
	 "GLctx.deleteSync(sync);sync.name=0;GL.gullpostRelease(GL.syncs,id,sync)"]
];

function exchange(source, before, after) {
	if (source.indexOf(before)<0 || source.indexOf(before)!==source.lastIndexOf(before)) {
		throw Error("Unexpected GL template fragment count");
	}
	return source.replace(before,()=>after);
}

function apply(source) {
	if (digest(source)!==original) throw Error("Expected the unmodified Godot 4.7.2 Web template");
	for (const [before,after] of edits) source = exchange(source,before,after);
	return source;
}

function verify(source) {
	for (const [before,after] of [...edits].reverse()) source = exchange(source,after,before);
	if (digest(source)!==original) throw Error("Unexpected template outside the GL pool");
	return source;
}

if (require.main === module) {
	if (realpathSync(release)!==release || !lstatSync(release).isFile()) throw Error("Check Web export location");
	const source = readFileSync(release,"utf8");
	const patched = apply(source);
	if (verify(patched)!==source) throw Error("GL pool verification mismatch");
	writeFileSync(release,patched,"utf8");
	console.log("Godot 4.7.2 WebGL pool",digest(patched));
}

module.exports = {apply,verify,marker,release};
