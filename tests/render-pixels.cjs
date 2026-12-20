"use strict";
// Native headless mode has no framebuffer. Render the real subviewports in a private web export.
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { once } = require("node:events");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");
const root = path.resolve(__dirname, "..");
const [engine, work] = process.argv.slice(2);
const project = path.join(work, "project");
const web = path.join(work, "web");

function prepare() {
	const templates = path.join("Godot", "export_templates", "4.7.2.stable", "web_nothreads_release.zip");
	fs.cpSync(path.join(process.env.APPDATA, templates), path.join(work, templates));
	fs.mkdirSync(project);
	fs.mkdirSync(web);
	for (const folder of ["art", "audio", "sim", "ui"]) {
		fs.cpSync(path.join(root, folder), path.join(project, folder), { recursive: true });
	}
	for (const suite of ["scene", "hud", "screens"]) {
		const file = suite + "_pixels.gd";
		fs.copyFileSync(path.join(__dirname, file), path.join(project, file));
	}
	const config = name => fs.readFileSync(path.join(root, name), "utf8");
	fs.writeFileSync(path.join(project, "export_presets.cfg"),
		config("export_presets.cfg").replace("res://booth/shell.html", ""));
	fs.writeFileSync(path.join(project, "project.godot"),
		config("project.godot").replace("res://ui/Main.tscn", "res://Runner.tscn"));
	fs.writeFileSync(path.join(project, "Runner.tscn"), `[gd_scene format=3]
[ext_resource type="Script" path="res://Runner.gd" id="1"]
[node name="Runner" type="Node"]
script = ExtResource("1")
`);
	fs.writeFileSync(path.join(project, "Runner.gd"), `extends Node

func _ready() -> void:
	var status := 0
	for name_prefix in ["scene", "hud", "screens"]:
		print(name_prefix + "_pixels")
		var suite = load("res://" + name_prefix + "_pixels.gd").new()
		add_child(suite)
		var result: int = await suite.finished
		status = maxi(status, result)
		suite.queue_free()
		await get_tree().process_frame
	var browser := JavaScriptBridge.get_interface("window")
	browser.pixelStatus = status
`);
	function run(...args) {
		const task = spawnSync(engine, ["--headless", "--audio-driver", "Dummy", "--path", project, ...args], {
			env: { ...process.env, APPDATA: work, LOCALAPPDATA: work }, windowsHide: true,
			timeout: 40000, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
		});
		console.log(args[0] + " exit " + task.status);
		if (task.stderr) console.error(args[0], task.stderr.trim());
		if (task.error) throw task.error;
		assert.equal(task.status, 0, args[0] + " failed: " + task.stdout.slice(-800));
	}
	run("--import");
	run("--export-release", "Web", path.join(web, "index.html"));
}

async function main() {
	prepare();
	const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".png": "image/png" };
	const server = http.createServer((req, res) => {
		const file = path.join(web, path.basename(new URL(req.url, "http://localhost").pathname));
		if (req.url === "/favicon.ico") return res.writeHead(204).end();
		if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
		res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream",
			"Content-Length": fs.statSync(file).size });
		fs.createReadStream(file).pipe(res);
	});
	let browser;
	try {
		server.listen(0, "127.0.0.1");
		await once(server, "listening");
		const free = os.freemem() / 2 ** 30;
		console.log(free.toFixed(1) + " GiB free");
		assert.ok(free >= 8, "Less than 8 GiB free");
		browser = await chromium.launch({ channel: process.env.GULLPOST_CHANNEL || "chrome", headless: true,
			args: ["--enable-unsafe-swiftshader", "--mute-audio"] });
		const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
		await page.addInitScript(() => {
			window.Gullpost = { register() {}, config: () => "{}", update() {} };
		});
		const errors = [];
		const completed = [];
		page.on("pageerror", error => errors.push(error.message));
		page.on("console", entry => {
			if (/^\d+ checks, 0 failures/.test(entry.text())) completed.push(entry.text());
			if (entry.type() === "error") errors.push(entry.text());
			if (/checks|_pixels|FAIL|ERROR|NO RENDERER/.test(entry.text())) console.log(entry.text());
		});
		await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
		await page.waitForFunction(() => Number.isInteger(window.pixelStatus), null, { timeout: 30000 });
		assert.deepEqual(errors, []);
		assert.equal(completed.length, 3);
		assert.equal(await page.evaluate(() => window.pixelStatus), 0);
	} finally {
		await browser?.close();
		server.close();
	}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
