extends SceneTree

const MainScene = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")
const Course = preload("res://sim/Course.gd")
const Palette = preload("res://art/Palette.gd")

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	if DisplayServer.get_name() == "headless":
		printerr("NO RENDERER")
		quit(2)
		return
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_NO_FOCUS,true)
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
		await process_frame
	return Engine.get_frames_drawn() > previous_frames and viewport_has_frame(viewport)

func render(viewport: SubViewport, game: Node2D) -> Image:
	game.queue_redraw()
	game.get_node("Harbor").queue_redraw()
	await process_frame
	RenderingServer.force_draw()
	await process_frame
	RenderingServer.force_draw()
	return viewport.get_texture().get_image()

func _run() -> void:
	var frames_before := Engine.get_frames_drawn()
	var viewport := SubViewport.new()
	viewport.size = Vector2i(1280,720)
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var display := TextureRect.new()
	display.texture = viewport.get_texture()
	display.size = Vector2(64,64)
	display.stretch_mode = TextureRect.STRETCH_SCALE
	display.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(display)
	var game := MainScene.instantiate() as Node2D
	viewport.add_child(game)
	game.set_process(false)
	game.audio.set_enabled(false)
	game.audio.set_music(false)
	await process_frame
	RenderingServer.force_draw()
	if not await wait_for_renderer(frames_before,viewport):
		printerr("NO RENDERER")
		quit(2)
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
	var states := ["held","flying","sealed","caught","missed","practice","wind","motion-on","motion-off"]
	var evidence_dir := ProjectSettings.globalize_path("res://docs/evidence/0.5.0")
	var directory_error := DirAccess.make_dir_recursive_absolute(evidence_dir)
	check(directory_error == OK,"HUD pixel evidence folder is available")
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
		var image := await render(viewport,game)
		frames[state_name] = image
		check(not image.is_empty() and image.get_width() == 1280 and image.get_height() == 720,
			state_name + " _draw_run renders one 1280x720 Image frame")
		if capture_states.has(state_name):
			var save_error := image.save_png(evidence_dir.path_join("hud-" + state_name + ".png"))
			check(save_error == OK,"saved hud-" + state_name + ".png")

	var held: Image = frames["held"]
	if held.get_width() == 1280 and held.get_height() == 720:
		pixel(held,Vector2(1000,100),Palette.WHITE,"right HUD card is a white sticker")
		check(count_near(held,Palette.SUN,0.12,Rect2i(52,127,53,53)) > 0,"stop badge has a visible sun fill")
		pixel(held,Vector2(1200,267),Palette.WHITE,"wind pill is visible on screen")
		pixel(held,Vector2(60,406),Palette.MINT,"countdown bar has a visible mint fill")
		pixel(held,Vector2(72,671),Palette.CREAM,"pending stamp has a visible cream fill")
		# The key prompt now shares the yellow footer pill instead of a separate white card.
		pixel(held,Vector2(700,685),Palette.SUN,"bottom key pill is visible on screen")
	var wind: Image = frames["wind"]
	if wind.get_width() == 1280 and wind.get_height() == 720:
		check(count_near(wind,Palette.MINT,0.12,Rect2i(1024,260,16,15)) > 0,"with-wind arrow pixels are mint on screen")

	var sealed: Image = frames["sealed"]
	var caught: Image = frames["caught"]
	var missed: Image = frames["missed"]
	if sealed.get_width() == 1280 and sealed.get_height() == 720:
		pixel(sealed,Vector2(72,671),Palette.MINT,"sealed stamp has a visible mint fill")
		pixel(sealed,Vector2(170,480),Palette.WHITE,"sealed mascot speech bubble is visible")
		check(count_confetti_pixels(sealed,Rect2i(620,520,56,60)) > 0,"sealed result confetti colours are visible near the landing point")
	if caught.get_width() == 1280 and caught.get_height() == 720:
		pixel(caught,Vector2(72,671),Palette.SUN,"caught stamp has a visible sun fill")
		check(count_confetti_pixels(caught,Rect2i(620,520,56,60)) == 0,"caught 60 result has no confetti colours near the landing point")
	if missed.get_width() == 1280 and missed.get_height() == 720:
		pixel(missed,Vector2(72,671),Palette.TOMATO,"missed stamp has a visible tomato fill")
		check(count_confetti_pixels(missed,Rect2i(620,520,56,60)) == 0,"missed 0 result has no confetti colours near the landing point")
	var reduced: Image = frames["motion-off"]
	if reduced.get_width() == 1280 and reduced.get_height() == 720:
		check(count_confetti_pixels(reduced,Rect2i(620,520,56,60)) == 0,"reduced motion suppresses all confetti colours")

	if failures.is_empty():
		print("%d checks, 0 failures" % checks)
	else:
		for failure in failures:
			printerr("FAIL: " + failure)
		print("%d checks, %d failures" % [checks,failures.size()])
	quit(0 if failures.is_empty() else 1)