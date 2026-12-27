extends Node

signal finished(status: int)

const MainScene = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")
const Course = preload("res://sim/Course.gd")
const Palette = preload("res://art/Palette.gd")
const Layout = preload("res://ui/PlayLayout.gd")
const Scenery = preload("res://art/Scenery.gd")

var checks := 0
var failures: Array[String] = []

func _ready() -> void:
	if DisplayServer.get_name() == "headless":
		printerr("NO RENDERER")
		finished.emit(2)
		return
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func near_color(first: Color, second: Color, tolerance: float = 0.08) -> bool:
	return absf(first.r-second.r) <= tolerance and absf(first.g-second.g) <= tolerance and absf(first.b-second.b) <= tolerance

func count_near(image: Image, target: Color, tolerance: float, bounds: Rect2i) -> int:
	var found := 0
	for y in range(bounds.position.y,mini(bounds.end.y,image.get_height())):
		for x in range(bounds.position.x,mini(bounds.end.x,image.get_width())):
			if near_color(image.get_pixel(x,y),target,tolerance):
				found += 1
	return found

func count_confetti_pixels(image: Image, bounds: Rect2i) -> int:
	var count := 0
	for color in [Palette.SUN,Palette.MINT,Palette.TOMATO,Palette.SKY]:
		count += count_near(image,color,0.05,bounds)
	return count

func portrait_matches(image: Image, pose: String, at: Vector2, width: float) -> bool:
	# Compare opaque samples to each original picture, including feather shading.
	var texture := load("res://art/reactions/mascot-"+pose+".png") as Texture2D
	if not texture:
		return false
	var source := texture.get_image()
	var scale_by := width/source.get_width()
	var sampled := 0
	var matched := 0
	for y in range(int(at.y)+5,mini(718,int(at.y)+int(scale_by*source.get_height())),4):
		for x in range(int(at.x)+7,mini(208,int(at.x)+int(width)),4):
			var reference := source.get_pixel(int((x+0.5-at.x)/scale_by),int((y+0.5-at.y)/scale_by))
			if reference.a > 0.98:
				sampled += 1
				if near_color(image.get_pixel(x,y),reference,0.09):
					matched += 1
	return sampled > 1200 and matched > sampled*0.92

func pixel(image: Image, point: Vector2, color: Color, detail: String) -> void:
	check(near_color(image.get_pixel(roundi(point.x),roundi(point.y)),color),detail)

func set_outcome(game: Node2D, points: int, at: float = 0.95) -> void:
	var record := {"points":points,"at":at,"bag":640.0,"ferry":640.0,"error":0.0,"tick":1}
	game.clock.outcome = record
	game.clock.slots.clear()
	game.clock.slots.append(record)
	game.clock.flight = Course.bag(game.clock.slot,0.0)
	game.clock.slot_tick = 120

func viewport_has_frame(viewport: SubViewport) -> bool:
	var image := viewport.get_texture().get_image()
	if image.is_empty() or image.get_width() != 1280 or image.get_height() != 720:
		return false
	var first := image.get_pixel(0,0)
	for y in range(0,720,90):
		for x in range(0,1280,160):
			if not near_color(image.get_pixel(x,y),first,0.02):
				return true
	return false

func wait_for_renderer(previous_frames: int, viewport: SubViewport) -> bool:
	var deadline := Time.get_ticks_msec()+15000
	while (Engine.get_frames_drawn() <= previous_frames or not viewport_has_frame(viewport)) and Time.get_ticks_msec() < deadline:
		RenderingServer.force_draw()
		await get_tree().process_frame
	return Engine.get_frames_drawn() > previous_frames and viewport_has_frame(viewport)

func render(viewport: SubViewport, game: Node2D) -> Image:
	game.queue_redraw()
	game.get_node("Harbor").queue_redraw()
	await get_tree().process_frame
	RenderingServer.force_draw()
	await get_tree().process_frame
	RenderingServer.force_draw()
	return viewport.get_texture().get_image()

func _run() -> void:
	var frames_before := Engine.get_frames_drawn()
	var viewport := SubViewport.new()
	viewport.size = Vector2i(1280,720)
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	add_child(viewport)
	var display := TextureRect.new()
	display.texture = viewport.get_texture()
	display.size = Vector2(64,64)
	display.stretch_mode = TextureRect.STRETCH_SCALE
	display.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(display)
	var game := MainScene.instantiate() as Node2D
	viewport.add_child(game)
	game.set_process(false)
	game.audio.set_enabled(false)
	game.audio.set_music(false)
	await get_tree().process_frame
	RenderingServer.force_draw()
	if not await wait_for_renderer(frames_before,viewport):
		printerr("NO RENDERER")
		finished.emit(2)
		return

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

	var capture_states := {"held":true,"flying":true,"sealed":true,"caught":true,"missed":true,"practice":true}
	var frames: Dictionary = {}
	var states := ["held","flying","sealed","caught","missed","practice","wind","motion-on","motion-off","ready","crossing","far-left","far-right","line-60"]
	var evidence_dir := ProjectSettings.globalize_path("user://evidence")
	var directory_error := DirAccess.make_dir_recursive_absolute(evidence_dir)
	check(directory_error == OK,"HUD pixel evidence folder is available")
	var hint_is_clear := true
	for index in range(7):
		var row: float = Scenery.glint_row(index)
		hint_is_clear = hint_is_clear and (row < Layout.KEYS.position.y or row > Layout.KEYS.end.y)
	check(hint_is_clear,"no small wave crosses the key hint")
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
			"line-60":
				# A deck catch 60 units right of the hatch, long after the contact shake has ended.
				set_outcome(game,60,0.2)
				game.clock.outcome["bag"] = 700.0
				game.clock.outcome["error"] = 60.0
				# The scene node gets the outcome in _process, which this suite switches off.
				game.stage.outcome = game.clock.outcome
			"missed": set_outcome(game,0)
			"practice":
				game.clock.practice = true
				game.clock.slot_tick = 90
			"ready","crossing","far-left","far-right":
				game.clock.slot = 2
				game.clock.slots.append({"slot":0,"points":100,"error":0.0,"at":2.4})
				game.clock.slots.append({"slot":1,"points":60,"error":58.7,"at":1.2})
				game.clock.slot_tick = {"ready":300,"crossing":293,"far-left":74,"far-right":402}[state_name]
			"motion-on":
				set_outcome(game,100)
				game.stage.motion = true
			"motion-off":
				set_outcome(game,100)
				game.reduce_motion = true
				game.stage.motion = false
		game.stage.slot = game.clock.slot
		game.stage.practice = game.clock.practice
		game.stage.still = not game.clock.outcome.is_empty()
		game.stage.local_time = game.clock.slot_tick*Course.STEP
		game._sync_buttons()
		var image := await render(viewport,game)
		frames[state_name] = image
		check(not image.is_empty() and image.get_width() == 1280 and image.get_height() == 720,
			state_name + " _draw_run renders one 1280x720 Image frame")
		if capture_states.has(state_name):
			var save_error := image.save_png(evidence_dir.path_join("hud-" + state_name + ".png"))
			check(save_error == OK and StageInk.harbor_gull() != null,"saved hud-" + state_name + ".png with the standing gull")

	var held: Image = frames["held"]
	pixel(held,Vector2(940,110),Palette.WHITE,"right HUD card is a white sticker")
	check(count_near(held,Palette.TOMATO,0.12,Rect2i(54,48,76,76)) > 800,"red stop number badge")
	pixel(held,Vector2(1190,253),Palette.WHITE,"wind pill is visible on screen")
	pixel(held,Vector2(960,341),Palette.MINT,"countdown bar has a visible mint fill")
	check(count_near(held,Palette.TOMATO,0.12,Rect2i(316,630,61,54)) > 300,"first pending stamp is red")
	check(count_near(held,Palette.WHITE,0.08,Rect2i(945,654,206,20)) > 100,"key hints on the water")
	for x in [1200,1216]:
		check(count_near(held,Palette.NAVY,0.05,Rect2i(x,652,7,22)) > 60,"pause bar %d" % x)
	pixel(frames["wind"],Vector2(1200,267),Palette.NAVY,"active wind arrow")
	check(count_near(frames["practice"],Palette.NAVY,0.05,Rect2i(1042,466,200,24)) > 150,"practice hint ink")

	var bounds := Rect2i(612,501,56,36)
	var quiet := count_confetti_pixels(frames["motion-off"],bounds)
	for state in ["sealed","caught","missed"]:
		var color: Color = {"sealed":Palette.SUN,"caught":Color("#cbe2f9"),"missed":Palette.TOMATO}[state]
		var image: Image = frames[state]
		check(count_near(image,color,0.12,Rect2i(318,639,57,54)) > 200,state+" completed stamp colour")
		check(count_near(image,Palette.WHITE,0.04,Rect2i(46,249,202,100)) > 8500,state+" upper speech")
		# The dark line of the point ends at the edge of the bubble. No piece of it shows in the white.
		check(count_near(image,Palette.WHITE,0.04,Rect2i(96,370,66,1)) == 66,state+" clean join under the upper bubble")
		# A star is praise. A miss gets the advice alone.
		var stars := count_near(image,Palette.MINT,0.05,Rect2i(54,338,24,24))
		check(stars == 0 if state == "missed" else stars > 15,state+" star beside the small line")
		var pose: String = {"sealed":"cheer","caught":"wink","missed":"gasp"}[state]
		# The cheering gull holds its wings out. All three stand on the bottom edge of the screen.
		var at := Vector2(6,495.26) if state == "sealed" else Vector2(13.33,445.33)
		check(portrait_matches(image,pose,at,232 if state == "sealed" else 240),state+" large portrait")
		var confetti := count_confetti_pixels(image,bounds)
		check(confetti > quiet+80 if state == "sealed" else confetti == quiet,state+" confetti relative to quiet deck")
	check(count_confetti_pixels(frames["motion-on"],bounds) > quiet+80,"reduced motion suppresses confetti")

	for state in ["ready","far-right","crossing","far-left"]:
		var lower: bool = state in ["ready","far-right"]
		var area := Rect2i(240,462,245,100) if lower else Rect2i(46,249,202,100)
		var image: Image = frames[state]
		check(count_near(image,Palette.WHITE,0.04,area) > 8500,state+" correct receipt pocket")
		if lower:
			check(count_near(image,Palette.WHITE,0.04,Rect2i(235,503,8,5)) == 40 and count_near(image,Palette.WHITE,0.04,Rect2i(236,564,8,3)) == 24,state+" clean join beside the lower bubble")
		check(count_near(image,Palette.WHITE,0.04,Rect2i(740,369,232,43)) > 3000,state+" active prompt")
		check(count_near(image,Palette.SUN,0.12,Rect2i(945,82,163,80)) > 500,state+" earned postage")
		check(count_near(image,Palette.SUN,0.12,Rect2i(318,639,57,54)) > 200,state+" first sealed")
		check(count_near(image,Color("#cbe2f9"),0.12,Rect2i(394,639,57,54)) > 200,state+" second caught")
		# The "Next . stop" label sits on its own white pill, right of the words, so the lighthouse cannot clash with it.
		check(count_near(image,Palette.WHITE,0.04,Rect2i(1185,311,22,18)) > 330,state+" next stop label sits on a white pill")

	# The distance line of a 60 is white inside a mint edge, so it does not melt into the mint rail.
	var line_frame: Image = frames["line-60"]
	check(count_near(line_frame,Palette.WHITE,0.05,Rect2i(662,548,16,5)) > 28,"a 60 point distance line has a white core on the mint rail")
	check(count_near(line_frame,Palette.MINT,0.10,Rect2i(662,552,16,1)) > 12,"a 60 point distance line has a mint edge")

	if failures.is_empty():
		print("%d checks, 0 failures" % checks)
	else:
		for failure in failures:
			print("FAIL: " + failure)
		print("%d checks, %d failures" % [checks,failures.size()])
	finished.emit(0 if failures.is_empty() else 1)