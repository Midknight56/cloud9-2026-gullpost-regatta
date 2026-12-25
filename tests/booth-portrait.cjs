"use strict";

const assert = require("node:assert/strict");
const { execFile, spawn } = require("node:child_process");
const { once } = require("node:events");
const { promisify } = require("node:util");
const { createHash } = require("node:crypto");
const { mkdir, mkdtemp, readFile, realpath, rm, writeFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const booth = path.join(__dirname,"..","dist","gullpost-0.5.0");
const evidence = path.join(booth,"..","evidence-0.5.0");
const root = "http://127.0.0.1:8765";
const report = { cases:[],pageErrors:[],external:[] };
const execute = promisify(execFile);

async function wait(page,expect) {
	const handle = await page.waitForFunction(expect,null,{ timeout:4200 });
	await handle.dispose();
}

async function run() {
	await mkdir(evidence,{ recursive:true });
	const archive = booth+"-offline.zip";
	const zip = await readFile(archive);
	report.releaseSha256 = createHash("sha256").update(zip).digest("hex");
	const temporaryRoot = await realpath(evidence);
	const folder = await realpath(await mkdtemp(path.join(temporaryRoot,"gullpost-portrait-")));
	assert.equal(path.dirname(folder),temporaryRoot);
	assert.ok(path.basename(folder).startsWith("gullpost-portrait-"));
	let server;
	let browser;
	try {
		const extract = [
			"import sys, zipfile, pathlib",
			"with zipfile.ZipFile(sys.argv[1]) as archive:",
			"    files = archive.namelist()",
			"    assert all(pathlib.Path(name).name == name and '/' not in name for name in files)",
			"    assert archive.testzip() is None",
			"    archive.extractall(sys.argv[2])"
		].join("\n");
		await execute("python",["-B","-c",extract,archive,folder],{ windowsHide:true });
		report.freshExtraction = true;
		server = spawn("python",[path.join(folder,"serve.py")],{ windowsHide:true,stdio:["ignore","pipe","pipe"] });
		await new Promise((resolve,reject) => {
			server.once("exit",(code) => reject(Error("Booth server exit "+code)));
			server.once("error",reject);
			server.stdout.once("data",resolve);
			server.stderr.once("data",(data) => reject(Error(String(data))));
		});
		browser = await chromium.launch({ channel:"chrome",args:["--enable-unsafe-swiftshader","--mute-audio"] });
		report.browser = browser.version();
		const actions = { restart:"Fresh turn", resume:"Resume practice", practice:"Practice" };
		for (const kind of ["picture","mixed","Enter","Space",...Object.keys(actions)]) {
			const context = await browser.newContext({ viewport:{ width:390,height:844 },hasTouch:true,serviceWorkers:"block" });
			try {
				await context.route("**/*",(route) => {
					if (route.request().url().startsWith(root+"/")) return route.continue();
					report.external.push(route.request().url());
					return route.abort("internetdisconnected");
				});
				const page = await context.newPage();
				page.on("pageerror",(error) => report.pageErrors.push(error.message));
				await page.goto(root+"/");
				await page.bringToFront();
				const control = page.locator("#mobile-tap");
				await control.waitFor({ state:"visible" });
				await wait(page,() => document.documentElement.dataset.lease === "active");
				if (kind === "picture") {
					// A finger on the picture itself, at points of the 1280 by 720 game: a swipe only scrolls, a tap plays.
					const picture = await page.locator("#dock").boundingBox();
					const at = (x,y) => [picture.x+x/1280*picture.width,picture.y+y/720*picture.height];
					const touch = await context.newCDPSession(page);
					const [x,y] = at(640,500);
					await touch.send("Input.synthesizeScrollGesture",{ x,y,yDistance:-90,speed:900,gestureSourceType:"touch" });
					await page.waitForTimeout(250);
					assert.equal(await page.evaluate(() => Gullpost.state().phase),"attract","a swipe on the picture starts no turn");
					await page.evaluate(() => scrollTo(0,0));
					await page.touchscreen.tap(...at(620,666));
					await wait(page,() => Gullpost.state().panel === "help");
					await page.touchscreen.tap(...at(1030,564));
					await wait(page,() => Gullpost.state().panel === "");
					await page.touchscreen.tap(...at(640,300));
					await wait(page,() => Gullpost.state().phase === "cue");
					await wait(page,() => Gullpost.state().phase === "play");
					await page.touchscreen.tap(...at(1211,663));
					await wait(page,() => Gullpost.state().phase === "paused");
					await page.touchscreen.tap(...at(803,423));
					await wait(page,() => Gullpost.state().phase === "cue");
					await wait(page,() => Gullpost.state().phase === "play");
					await page.touchscreen.tap(...at(640,300));
					report.pictureTaps = "Swipe, painted How to play, Back, open sky, round pause, Fresh turn, drop";
				} else if (kind === "mixed") {
					await page.setViewportSize({width:844,height:390});
					const dock = await page.locator("#canvas").boundingBox();
					const tap = await control.boundingBox();
					assert.ok(dock.x+dock.width <= tap.x && tap.height >= 44 && tap.x+tap.width <= 844-16);
					const links = await page.locator(".utility a").all();
					assert.equal(links.length, 2);
					for (const link of links) {
						const bounds = await link.boundingBox();
						assert.ok(bounds && bounds.y >= dock.y+dock.height+12 && bounds.y+bounds.height <= 390-16,
							"landscape links clear the canvas and bottom edge");
					}
					await page.screenshot({path:path.join(evidence,"landscape-title.png")});
					await page.setViewportSize({width:390,height:844});
					const actions = page.locator("#mobile-actions");
					const command = async (name) => actions.getByRole("button",{name,exact:true}).tap();
					await command("Settings");
					await command("Music on");
					await command("Sound on");
					await command("Music off (muted)");
					assert.deepEqual(await page.evaluate(()=>[Gullpost.state().audio,Gullpost.state().music]),[false,true]);
					await command("Sound off");
					await command("Motion full");
					await command("Standard contrast");
					await command("Credits");
					await wait(page,() => Gullpost.state().panel === "credits");
					await command("Back");
					await wait(page,() => Gullpost.state().panel === "settings");
					await page.screenshot({path:path.join(evidence,"portrait-settings.png")});
					await command("Back");
					await command("How to play");
					assert.match(await page.locator("#mobile-readout").textContent(),/100/);
					await command("Back");
					await wait(page,() => Gullpost.state().panel === "");
					report.accessibility = "Master mute, independent music, motion, contrast, credits and help";
					const box = await control.boundingBox();
					const x = box.x + box.width/2;
					const y = box.y + box.height/2;
					await page.mouse.move(x,y);
					await page.mouse.down();
					await wait(page,() => Gullpost.state().phase === "cue");
					await page.touchscreen.tap(x,y);
					await wait(page,() => Gullpost.state().phase === "play");
					await page.touchscreen.tap(x,y);
					await page.waitForTimeout(180);
					assert.match(await page.locator("#mobile-readout").textContent(),/Tap to drop/);
					await page.screenshot({path:path.join(evidence,"portrait-high-contrast.png")});
					await page.mouse.up();
					await page.touchscreen.tap(x,y);
				} else if (actions[kind]) {
					const row = page.locator("#mobile-actions");
					if (kind !== "practice") {
						await control.tap();
						await wait(page,() => Gullpost.state().phase === "cue");
						await row.getByRole("button",{ name:"Pause",exact:true }).tap();
						await wait(page,() => Gullpost.state().phase === "paused");
					}
					await row.getByRole("button",{ name:actions[kind],exact:true }).focus();
					await page.keyboard.down("Enter");
					await wait(page,() => Gullpost.state().phase === "cue");
					await wait(page,() => Gullpost.state().phase === "play");
					await control.tap();
					await page.waitForTimeout(180);
					assert.match(await page.locator("#mobile-readout").textContent(),/Tap to drop/);
					await page.keyboard.up("Enter");
					await control.tap();
				} else {
					await control.focus();
					await page.keyboard.down(kind);
					await wait(page,() => Gullpost.state().phase === "cue");
					await wait(page,() => Gullpost.state().phase === "play");
					await page.keyboard.down(kind);
					await page.waitForTimeout(180);
					assert.match(await page.locator("#mobile-readout").textContent(),/Tap to drop/);
					await page.keyboard.up(kind);
					await page.keyboard.press(kind);
				}
				await wait(page,() => Gullpost.state().label.endsWith("Mail in flight"));
				await page.screenshot({ path:path.join(evidence,"portrait-fresh-"+kind+".png") });
				report.cases.push({ input:kind, heldPressReleased:false, freshPressReleased:true });
			} finally {
				await context.close();
			}
		}
		assert.deepEqual(report.external,[]);
		assert.deepEqual(report.pageErrors,[]);
	} finally {
		try {
			if (browser) await browser.close();
		} finally {
			if (server && server.exitCode === null && server.signalCode === null) {
				const stopped = once(server,"exit");
				server.kill();
				await stopped;
			}
			await rm(folder,{ recursive:true,force:true,maxRetries:10,retryDelay:200 });  // Windows can hold the folder for a moment after the browser closes
			report.temporaryFolderRemoved = true;
			await writeFile(path.join(evidence,"portrait-input.json"),JSON.stringify(report,null,2)+"\n");
		}
	}
	console.log(JSON.stringify(report));
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
