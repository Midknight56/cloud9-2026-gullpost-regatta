"use strict";

// Exercise the actual generated bindings with a fake GL context. No browser
// or GPU is needed. Verify the template signature before running any code.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {apply, verify, release} = require("../tools/gl-pool.cjs");
const source = fs.readFileSync(release,"utf8");
const original = verify(source);
assert.equal(apply(original),source);
assert.throws(()=>apply(original+" "),/unmodified/);
assert.throws(()=>apply(source),/unmodified/);
assert.throws(()=>verify(source+" "),/outside/);
assert.throws(()=>verify(source.replace("gullpostRelease:","drift:")),/fragment/);

function fragment(begin,end) {
	const a = source.indexOf(begin);
	const b = source.indexOf(end,a);
	assert.ok(a>=0 && b>a);
	return source.slice(a,b);
}

const HEAP32 = new Int32Array(8);
const alive = new Set();
let deleting = 0;
function object(kind) {
	const item = {kind};
	alive.add(item);
	return item;
}
function remove(item,kind) {
	assert.equal(item.kind,kind);
	assert.ok(alive.delete(item));
	deleting++;
}
const GLctx = {
	createBuffer:()=>object("buffers"),
	createVertexArray:()=>object("vaos"),
	fenceSync:()=>object("syncs"),
	deleteBuffer:item=>remove(item,"buffers"),
	deleteVertexArray:item=>remove(item,"vaos"),
	deleteSync:item=>remove(item,"syncs")
};
const bindings = {HEAP32,GLctx};
const body = fragment("var GL={counter:",",getSource:")+"};"+
	["GenBuffers","GenVertexArrays","FenceSync","DeleteBuffers","DeleteVertexArrays","DeleteSync"]
		.map(name=>fragment("var _emscripten_gl"+name+"=",";var _gl"+name+"=")+";").join("");
vm.runInNewContext(body,bindings,{timeout:1000});
const {GL} = bindings;
const kinds = ["buffers","vaos","syncs"];
function create(kind) {
	if (kind === "syncs") return bindings._emscripten_glFenceSync(0,0);
	if (kind === "buffers") bindings._emscripten_glGenBuffers(1,0);
	if (kind === "vaos") bindings._emscripten_glGenVertexArrays(1,0);
	return HEAP32[0];
}
function drop(kind,id) {
	HEAP32[0]=id;
	if (kind === "syncs") bindings._emscripten_glDeleteSync(id);
	if (kind === "buffers") bindings._emscripten_glDeleteBuffers(1,0);
	if (kind === "vaos") bindings._emscripten_glDeleteVertexArrays(1,0);
}

// Keep one live name in every table throughout reuse. Three free names
// must return to their own tables even in a different allocation order.
const held = kinds.map(kind=>{const id=create(kind); return {kind,id,item:GL[kind][id]};});
const ids = kinds.map(create);
assert.deepEqual(ids,[4,5,6]);
for (const [index,kind] of kinds.entries()) {
	const id=ids[index];
	GL.gullpostRelease(GL[kind],id,{});
	assert.ok(GL[kind][id]);
	drop(kind,id);
	drop(kind,id);
	drop(kind,0);
	drop(kind,-1);
	drop(kind,123456);
	assert.equal(GL[kind][id],null);
	assert.equal(GL.gullpostPools.get(GL[kind]).length,1);
}
assert.equal(deleting,3);
assert.equal(GL.getNewId(GL.textures),7);
assert.equal(GL.getNewId(GL.programs),8);
for (const n of [2,0,1]) assert.equal(create(kinds[n]),ids[n]);
assert.equal(GL.counter,9);
const untouched = object("textures");
GL.textures[7] = untouched;
GL.gullpostRelease(GL.textures,7,untouched);
assert.equal(GL.textures[7],untouched);
assert.equal(GL.gullpostPools.has(GL.textures),false);
for (const id of [0,-1,0.5,GL.counter]) {
	const item={};
	GL.vaos[id]=item;
	GL.gullpostRelease(GL.vaos,id,item);
	assert.equal(GL.vaos[id],item);
	delete GL.vaos[id];
}

for(let cycle=0;cycle<50000;cycle++) {
	for(const [index,kind] of kinds.entries()) {
		const id=ids[index];
		drop(kind,id);
		assert.equal(create(kind),id);
		assert.equal(GL[kind][id].kind,kind);
	}
}
assert.equal(GL.counter,9);
assert.equal(deleting,150003);
assert.equal(alive.size,7);
for(const {kind,id,item} of held) assert.equal(GL[kind][id],item);

// A thrown driver deletion never releases a slot. A stale free list
// cannot replace a still-live object, even when deliberately corrupted.
const originalDelete = GLctx.deleteBuffer;
GLctx.deleteBuffer=()=>{throw Error("driver test");};
assert.throws(()=>drop("buffers",4),/driver test/);
assert.ok(GL.buffers[4]);
assert.equal(GL.gullpostPools.get(GL.buffers).length,0);
GLctx.deleteBuffer=originalDelete;
GLctx.currentPixelPackBufferBinding = GLctx.currentPixelUnpackBufferBinding = 4;
drop("buffers",4);
assert.equal(GLctx.currentPixelPackBufferBinding,0);
assert.equal(GLctx.currentPixelUnpackBufferBinding,0);
GL.gullpostPools.get(GL.buffers).push(held[0].id);
assert.equal(create("buffers"),4);
assert.equal(GL.buffers[held[0].id],held[0].item);
assert.equal(create("buffers"),9);
console.log("GL pool passed 150,000 release/reuse cycles, live guards, invalid and duplicate deletes, table separation and template drift");

if (process.argv.includes("--memory")) {
	const path = require("node:path");
	const {createHash} = require("node:crypto");
	const dist = path.dirname(path.dirname(release));
	const proof = JSON.parse(fs.readFileSync(path.join(dist,"evidence-0.3.1","booth-memory-0.3.1.json"),"utf8"));
	const zip = fs.readFileSync(path.join(dist,"gullpost-0.3.1-offline.zip"));
	assert.equal(proof.release,createHash("sha256").update(zip).digest("hex"));
	assert.equal(proof.instrumentGL,true);
	for(const mode of ["public-clock","direct-clock","wall"]) {
		const probe = proof.comparisons.find(sample=>sample.mode===mode);
		assert.deepEqual(probe.errors,[]);
		assert.deepEqual(probe.external,[]);
		const byTurn = turn=>probe.checkpoints.find(row=>row.turn === turn).game;
		if (mode === "wall") {
			assert.equal(byTurn("idle 15s").gl.nextId,byTurn("warm").gl.nextId);
			for(const kind of kinds) {
				assert.equal(byTurn(1).gl.tables[kind].inUse,byTurn(2).gl.tables[kind].inUse);
			}
		} else {
			// The first results panel and immediate new guest populate the
			// remaining caches. The rest of this identical course must plateau.
			for(const turn of [6,9,12]) {
				assert.deepEqual(byTurn(turn).gl,byTurn(3).gl);
				assert.equal(byTurn(turn).liveNodes,byTurn(3).liveNodes);
				assert.equal(byTurn(turn).jsListeners,byTurn(3).jsListeners);
			}
		}
	}
	console.log("WebGL registry held during idle and across both repeated-turn probes");
}
