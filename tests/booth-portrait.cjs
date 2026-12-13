"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { mkdir, readFile, writeFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");

const booth = path.join(__dirname,"..","dist","gullpost-0.1.1");
const evidence = path.join(booth,"..","evidence");
const root = "http://127.0.0.1:8765";
const report = { cases:[],pageErrors:[],external:[] };

async function wait(page,expect) {
	const handle = await page.waitForFunction(expect,null,{ timeout:4200 });
	await handle.dispose();
}

async function run() {
	await mkdir(evidence,{ recursive:true });
	const zip = await readFile(booth+"-offline.zip");
	report.releaseSha256 = createHash("sha256").update(zip).digest("hex");
	const server = spawn("python",[path.join(booth,"serve.py")],{ windowsHide:true,stdio:["ignore","pipe","pipe"] });
	let browser;
	try {
		await new Promise((resolve,reject) => {
			server.once("exit",(code) => reject(Error("Booth server exit "+code)));
			server.once("error",reject);
			server.stdout.once("data",resolve);
			server.stderr.once("data",(data) => reject(Error(String(data))));
		});
		browser = await chromium.launch({ channel:"chrome",args:["--enable-unsafe-swiftshader"] });
		report.browser = browser.version();
		for (const kind of ["mixed","Enter","Space"]) {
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
				if (kind === "mixed") {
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
					await page.mouse.up();
					await page.touchscreen.tap(x,y);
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
		await writeFile(path.join(evidence,"portrait-input.json"),JSON.stringify(report,null,2)+"\n");
		if (browser) await browser.close();
		server.kill();
	}
	console.log(JSON.stringify(report));
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
