"use strict";

// Installed only in a clean test page. No game or host code depends on this.
module.exports = function outputProbes() {
	const samples = [];
	const events = [];
	const audio = {frames:0, channels:2, peak:0, clipping:0, rate:0, blocks:[]};
	// Count started and finished Web Audio sources without retaining any of them.
	const voices = {started:0, ended:0, peakActive:0};
	const start = AudioBufferSourceNode.prototype.start;
	AudioBufferSourceNode.prototype.start = function(...args) {
		const result = start.apply(this,args);
		voices.started++;
		voices.peakActive = Math.max(voices.peakActive,voices.started-voices.ended);
		this.addEventListener("ended",()=>voices.ended++,{once:true});
		return result;
	};
	let graph;
	const connect = AudioNode.prototype.connect;
	AudioNode.prototype.connect = function(destination,...args) {
		const result = connect.call(this,destination,...args);
		if (destination instanceof AudioDestinationNode) {
			const context = this.context;
			if (!graph) {
				// A parallel, silent monitor. Preserve every real output connection.
				graph = context.createScriptProcessor(2048,2,1);
				audio.rate = context.sampleRate;
				connect.call(graph,destination);
				graph.onaudioprocess = (e) => {
					const input = e.inputBuffer;
					const left = input.getChannelData(0);
					const right = input.getChannelData(1);
					let peak = 0;
					let power = 0;
					for (let i=0; i<left.length; i++) {
						peak = Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
						power += (left[i]*left[i]+right[i]*right[i])/2;
						if (Math.max(Math.abs(left[i]),Math.abs(right[i])) >= 1) audio.clipping++;
					}
					audio.blocks.push({t:performance.now(), peak, rms:Math.sqrt(power/left.length)});
					audio.frames += left.length;
					audio.peak = Math.max(audio.peak,peak);
					// Keep the complete mono game mix, no microphone or other apps.
					const block = new Int16Array(left.length);
					for(let i=0; i<left.length; i++) block[i] = Math.round((left[i]+right[i])*16383);
					samples.push(block);
				};
			}
			connect.call(this,graph);
		}
		return result;
	};
	document.addEventListener('gullpost:state',({detail})=>events.push({t:performance.now(),...detail}));
	window.outputMetrics = () => ({events,audio,blocks:samples.length,voices});
	window.waveBlock = (start,end) => {
		let data = "";
		for (const part of samples.slice(start,end)) data += String.fromCharCode(...new Uint8Array(part.buffer));
		return btoa(data);
	};
};
