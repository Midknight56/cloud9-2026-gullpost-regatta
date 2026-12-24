extends SceneTree

const MainScene = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")
const Course = preload("res://sim/Course.gd")
const Palette = preload("res://art/Palette.gd")
const StageInk = preload("res://art/StageInk.gd")

const Layout = preload("res://ui/PlayLayout.gd")
const Swing = preload("res://sim/Swing.gd")

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func fit(font: Font, value: String, size: int, width: float, description: String) -> void:
	var measured := font.get_string_size(value,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x
	check(measured <= width,"card text '%s' width %.1f exceeds %.1f px" % [value,measured,width] if measured > width else description)

func set_outcome(game: Node2D, points: int, at: float = 0.95) -> void:
	var record := {"points":points,"at":at,"bag":640.0,"ferry":640.0,"error":0.0,"tick":1}
	game.clock.outcome = record
	game.clock.slots.clear()
	game.clock.slots.append(record)
	game.clock.flight = Course.bag(game.clock.slot,0.0)
	game.clock.slot_tick = 120

func check_bubble_clear(game: Node2D, state_name: String) -> void:
	check(game.buttons.size() == 17,state_name+" keeps all 17 controls")
	var half := Course.deck_half(game.clock.slot,game.clock.practice,game.difficulty)
	var x: float = game.stage.ferry_center()
	var bubble := Layout.bubble(x,half,game.stage.still,game.clock.practice,game.reduce_motion)
	var parts := [Layout.tail(bubble),Layout.burst(bubble),bubble.grow_individual(0,0,0,8)]
	var hit: Dictionary = game._receipt()
	if not hit.is_empty():
		parts.append(Layout.portrait(Layout.pose(hit.points)).grow(4))
	for part: Rect2 in parts:
		for obstacle: Rect2 in [Layout.STOP,Layout.SCORE,Layout.WIND,Layout.hull(x,half),Layout.cabin(x,half)]:
			check(not part.intersects(obstacle),state_name+" clears cards and full ferry")
		for button: Button in game.buttons.values():
			if button.visible:
				check(not part.intersects(button.get_rect()),state_name+" clears visible buttons")
	check_hud_boxes_clear(game,state_name)

func check_hud_boxes_clear(game: Node2D, state_name: String) -> void:
	# The next stop pill and the countdown bar under it are one group.
	var boxes: Array[Rect2] = [Layout.STOP,Layout.SCORE,Layout.WIND,Layout.NEXT.merge(Layout.TIMER),Layout.KEYS]
	if game._can_prompt():
		boxes.append(Layout.GUIDE if game.clock.practice else Layout.PROMPT)
	if game.clock.practice:
		boxes.append(Layout.HINT)
	for i in range(8):
		boxes.append(Rect2(Layout.pin(i,game.clock.slots.size())-Vector2(32,32),Vector2(64,69)))
	for button: Button in game.buttons.values():
		if button.visible:
			boxes.append(button.get_rect())
	for i in range(boxes.size()):
		for j in range(i+1,boxes.size()):
			# The layout rule is 12 units between neighbours; 11.99 absorbs float rounding of the pins.
			check(not boxes[i].grow(11.99).intersects(boxes[j]),state_name+" cards and controls keep a 12 unit gap")

func check_sweep() -> void:
	check(Layout.NEXT.position.y-Layout.WIND.end.y >= 11.99,"next stop pill keeps 12 units under the wind card")
	check(Layout.NEXT.size.x == Layout.TIMER.size.x and Layout.NEXT.position.x == Layout.TIMER.position.x and Layout.NEXT.end.y <= Layout.TIMER.position.y+1.0,
		"next stop pill sits on the countdown bar")
	check(Layout.PROMPT.position.y-Layout.TIMER.end.y >= 11.99 and Layout.GUIDE.position.y-Layout.TIMER.end.y >= 11.99,
		"the tap pills keep 12 units under the countdown bar")
	# Independent painted limits including rocking, shake and filtering.
	for half in [105.0,134.7,135.0]:
		for step in range(3701):
			var x := 455.0+step/10.0
			var hull := Rect2(x-half-54,520,half*2+111,105)
			var cabin := Rect2(x,475,half+65,100)
			for reduced in [true,false]:
				var bubble := Layout.bubble(x,half,false,half == 135.0,reduced)
				for part: Rect2 in [bubble.grow_individual(0,0,0,8),Layout.tail(bubble),Layout.burst(bubble),Rect2(9,441,249,279),Layout.PROMPT,Layout.GUIDE]:
					check(not part.intersects(hull) and not part.intersects(cabin),"clear across ferry sweep")
				check(not Layout.HINT.intersects(hull) and not Layout.HINT.intersects(cabin),"practice hint clear")
			for i in range(8):
				check(not Layout.tag(i,x,half).intersects(hull),"next tag avoids keel")
	check(Layout.bubble(743,105,false,false,false) == Layout.LOW,"lower bubble fits with room to spare")
	check(Layout.bubble(455,105,false,false,false) == Layout.HIGH,"unsafe low bubble moves entirely above")
	check(Layout.LOW.intersects(Layout.hull(540,105)),"deliberate crossing fails clearance")
	for slot in range(8):
		for tick in range(1,Course.RELEASE_TICKS+1):
			var time := tick*Course.STEP
			var start := Swing.position(time,Course.STOPS[slot].x)
			var held := Rect2(start-Vector2(33,52),Vector2(66,102))
			check(not Layout.PROMPT.intersects(held) and not Layout.burst(Layout.LOW).intersects(held),"sack clears call and award")
			var trace := Course.bag(slot,time)
			var hit := Course.contact(slot,trace,0,1,true)
			var prev := start
			for j in range(1,16):
				var point := trace.point(hit.elapsed*j/15.0)
				var swept := Rect2(prev,Vector2.ZERO).expand(point).grow(6)
				check(not swept.intersects(Layout.GUIDE) and not swept.intersects(Layout.HIGH) and not swept.intersects(Layout.burst(Layout.HIGH)),"projection clears practice feedback")
				check(swept.position.x-32 > 258 and swept.end.x+32 < Layout.WIND.position.x,"flight stays in clear channel")
				prev = point
			var ring := Rect2(hit.bag-37,496,74,90)
			check(not ring.intersects(Layout.HIGH) and not ring.intersects(Layout.burst(Layout.HIGH)),"contact feedback clears landing ring")

func check_poses() -> void:
	for pose: String in Layout.POSES:
		var image := StageInk.plate("res://art/reactions/mascot-"+pose+".png",Layout.POSES[pose]).get_image()
		var bounds := Layout.portrait(pose)
		var clear := true
		var tail := Layout.tail(Layout.LOW)
		var count := 0
		for y in range(image.get_height()):
			var row := bounds.position.y+y*bounds.size.y/image.get_height()
			if row > Layout.LOW.end.y+18:
				break
			for x in range(image.get_width()-1,-1,-1):
				if image.get_pixel(x,y).a < 0.12:
					continue
				var right := bounds.position.x+x*bounds.size.x/image.get_width()+4
				var edge := Layout.LOW.position.x
				if absf(row-tail.get_center().y) < 32:
					edge = minf(edge,tail.position.x-4+maxf(0,absf(row-tail.get_center().y)-4)*1.1)
				if right >= edge:
					clear = false
				count += 1
				break
		check(clear and count > 100,pose+" visible silhouette avoids bubble and tail")
		check(bounds.end.y >= 720 and bounds.position.x >= 0,pose+" stands on the bottom edge of the screen")

# Everything that is made once and kept: loaded pictures, panel textures and the letters of each font size.
func made(game: Node2D) -> Dictionary:
	var kept := {}
	for path: String in StageInk.plates:
		kept["picture "+path.get_file()] = true
	for key: String in game.surfaces:
		kept["panel "+key] = true
	var server := TextServerManager.get_primary_interface()
	for path: String in StageInk.font_cache:
		for font: RID in StageInk.font_cache[path].get_rids():
			for size: Vector2i in server.font_get_size_cache_list(font):
				for glyph: int in server.font_get_glyph_list(font,size):
					kept["letter %d of %s at %s" % [glyph,path.get_file(),size]] = true
	return kept

# A slow PC cannot make a whole play screen in one frame. The title makes it, so no ferry waits for it.
func check_first_ferry() -> void:
	var game := MainScene.instantiate()
	root.add_child(game)
	game.audio.set_enabled(false)
	for frame in range(30):
		await process_frame
	var before := made(game)
	game.set_process(false)
	var errors := [0.0,3.1,-27.4,56.8,-90.2]
	for practice: bool in [false,true]:
		game.clock.begin(0,practice,"booth")
		game.clock.phase = Regatta.Phase.PLAY
		for index in range(8):
			game.clock.slot = index
			game.clock.outcome = {}
			game.clock.flight = null
			for tick in [0,150,300,410,412,414,416,418]:
				game.clock.slot_tick = tick
				game.queue_redraw()
				await process_frame
			game.clock.flight = Course.bag(index,0.0)
			game.queue_redraw()
			await process_frame
			for points: int in [100,60,0]:
				for late: bool in ([false,true] if points == 0 else [false]):
					var hit := {"slot":index,"points":points,"at":0.95,"bag":640.0,"ferry":640.0,"tick":1}
					if late:
						hit["timeout"] = true
					else:
						hit["error"] = errors[(index+points) % errors.size()]
					game.clock.outcome = hit
					game.queue_redraw()
					await process_frame
			game.clock.slots.append(game.clock.outcome)
	await process_frame
	var new_work: Array[String] = []
	for thing: String in made(game):
		if not before.has(thing):
			new_work.append(thing)
	check(before.size() > 100,"the title made its own pictures, panels and letters")
	check(new_work.is_empty(),"the run had to make %d things: %s" % [new_work.size(),", ".join(new_work.slice(0,14))])
	game.queue_free()
	await process_frame

func _run() -> void:
	if DisplayServer.get_name() == "headless":
		print("pixel checks need a renderer: run tools/test_pixels.ps1")
	await check_first_ferry()
	var game := MainScene.instantiate()
	root.add_child(game)
	await process_frame
	game.set_process(false)
	game.audio.set_enabled(false)
	game.clock.phase = Regatta.Phase.PLAY
	game.clock.slot = 0
	game.clock.practice = false
	game.clock.slots.clear()
	game.clock.outcome = {}
	game.clock.flight = null
	game.clock.release_tick = -1
	game.clock.slot_tick = 0
	game.screen = ""
	game.reduce_motion = false
	game.stage.motion = true
	game.stage.still = false
	game.stage.local_time = 0.0
	game._sync_buttons()

	var states := ["held","flying","sealed","caught","missed","practice","wind","motion-on","motion-off"]
	for state_name: String in states:
		game.clock.slot = 0
		game.clock.practice = false
		game.clock.slots.clear()
		game.clock.outcome = {}
		game.clock.flight = null
		game.clock.release_tick = -1
		game.clock.slot_tick = 0
		game.reduce_motion = false
		game.stage.motion = true
		if state_name == "wind":
			game.clock.slot = 2
		match state_name:
			"flying":
				game.clock.flight = Course.bag(game.clock.slot,0.0)
				game.clock.release_tick = 1
				game.clock.slot_tick = 90
			"sealed": set_outcome(game,100)
			"caught": set_outcome(game,60)
			"missed": set_outcome(game,0)
			"practice":
				game.clock.practice = true
				game.clock.slot_tick = 90
			"motion-on":
				set_outcome(game,100)
				game.stage.motion = true
			"motion-off":
				set_outcome(game,100)
				game.reduce_motion = true
				game.stage.motion = false
		game.stage.still = not game.clock.outcome.is_empty()
		game.stage.local_time = game.clock.slot_tick*Course.STEP
		game._sync_buttons()
		check_bubble_clear(game,state_name)

	check(StageInk.plate("res://art/mascot-cheer.png",Vector2(300,300)) != null,"cheer mascot loads at 300x300")
	check(StageInk.plate("res://art/mascot-wink.png",Vector2(300,300)) != null,"wink mascot loads at 300x300")
	check(StageInk.plate("res://art/mascot-gasp.png",Vector2(300,300)) != null,"gasp mascot loads at 300x300")

	for method in ["_receipt","_can_prompt","_draw_postage","_draw_route","_draw_paper","_draw_prompt"]:
		check(game.has_method(method),method+" draws the live route")
	for pose in ["wink","cheer","gasp"]:
		check(ResourceLoader.exists("res://art/reactions/mascot-"+pose+".png"),pose+" portrait")
	var standard := StageInk.text_font(700)
	var display := StageInk.display_font()
	check_poses()
	check_sweep()
	fit(display,"8",56,70,"single digit")
	for name: String in Course.NAMES:
		var adjusted: Dictionary = game._fit_title_line(name,188,33,true)
		check(adjusted.text == name and adjusted.size >= 23,"complete stop name")
		fit(display,name,adjusted.size,188,"pictured stop name")
	for stop: Vector3 in Course.STOPS:
		fit(standard,game._breeze(stop.z),21,187,"signed wind")
	for value in ["8 centered","8 caught"]:
		fit(standard,value,17,86,"postage chip")
	for value in ["Deck catch!","Hatch sealed!","Overboard!","Too late!"]:
		fit(display,value,40 if value in ["Overboard!","Hatch sealed!"] else 49,242,"receipt title")
	fit(display,"TAP TO DROP!",32,202,"release call")
	fit(display,"/ 800",33,92,"maximum")
	for total in [0,60,100,160,600,800]:
		var span := 0.0
		for digit in str(total):
			span += game.DIGIT_WIDTHS[int(digit)]/1.5
		check(span+12 <= 184,"postage leaves the denominator clear")
	for done in range(9):
		var raised := 0
		for i in range(8):
			if Layout.pin(i,done).y < 666:
				raised += 1
		check(raised == int(done < 8),"NEXT only on first unresolved badge")
	check(Palette.contrast(Color("#14795f"),Palette.WHITE) >= 4.5,"small teal lettering meets contrast")
	for fill in [Palette.WHITE,Palette.CREAM,Palette.SUN,Palette.MINT]:
		check(Palette.contrast(Palette.NAVY,fill) >= 4.5,"navy HUD text meets 4.5:1 contrast on %s" % fill.to_html())

	print("%d checks, %d failures" % [checks,failures.size()])
	for failure in failures.slice(0,20):
		printerr("FAIL: " + failure)
	quit(0 if failures.is_empty() else 1)