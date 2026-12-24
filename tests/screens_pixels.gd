extends Node

signal finished(status: int)

const Main = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")
const Palette = preload("res://art/Palette.gd")

var checks := 0
var failures: Array[String] = []
var evidence_dir := ""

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
	game.get_node("Postcard").queue_redraw()
	await get_tree().process_frame
	RenderingServer.force_draw()
	await get_tree().process_frame
	RenderingServer.force_draw()
	return viewport.get_texture().get_image()

func save_frame(image: Image, name: String) -> void:
	check(image.save_png(evidence_dir.path_join("screen-"+name+".png")) == OK and StageInk.harbor_gull() != null,"saved screen-"+name+".png with the standing gull")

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
	var game := Main.instantiate() as Node2D
	viewport.add_child(game)
	game.set_process(false)
	game.audio.set_enabled(false)
	game.audio.set_music(false)
	game.sound_enabled = true
	game.music_enabled = true
	game.reduce_motion = false
	game.contrast = false
	game.difficulty = "booth"
	game._sync_buttons()
	await get_tree().process_frame
	RenderingServer.force_draw()
	if not await wait_for_renderer(frames_before,viewport):
		printerr("NO RENDERER")
		finished.emit(2)
		return

	evidence_dir = ProjectSettings.globalize_path("user://evidence")
	check(DirAccess.make_dir_recursive_absolute(evidence_dir) == OK,"screen evidence folder is available")
	var images: Dictionary = {}
	game.screen = ""
	game.clock.phase = Regatta.Phase.ATTRACT
	game._sync_buttons()
	images["title"] = await render(viewport,game)
	var title: Image = images["title"]
	check(count_near(title,Palette.NAVY,0.12,Rect2i(1023,269,172,170)) > 80,"standing gull pixels appear beside the title")
	check(count_near(title,Palette.SUN,0.12,Rect2i(78,638,234,56)) > 500,"primary button sun fill is rendered")
	check(count_near(title,Palette.WHITE,0.04,Rect2i(336,638,164,56)) > 500,"normal button white fill is rendered")
	var board: Button = game.buttons["board"]
	game._set_button_disabled("board",true)
	var disabled_style := board.get_theme_stylebox("normal").duplicate() as StyleBoxFlat
	disabled_style.bg_color = Color(Palette.CREAM,0.0)
	board.add_theme_stylebox_override("normal",disabled_style)
	var under_button: Image = await render(viewport,game)
	var background: Color = under_button.get_pixel(1175,660)
	disabled_style.bg_color = Color(Palette.CREAM,0.6)
	board.add_theme_stylebox_override("normal",disabled_style)
	var disabled_frame := await render(viewport,game)
	var expected_disabled := Palette.CREAM.lerp(background,0.4)
	check(near_color(disabled_frame.get_pixel(1175,660),expected_disabled,0.08),"disabled button renders 60 percent cream over its background")
	game._set_button_disabled("board",false)
	save_frame(title,"title")

	game.screen = "settings"
	game._sync_buttons()
	images["settings"] = await render(viewport,game)
	var settings: Image = images["settings"]
	check(count_near(settings,Palette.SUN,0.08,Rect2i(123,131,1034,68)) > 1000,"settings header strip is sun on screen")
	check(count_near(settings,Palette.MINT,0.10,Rect2i(990,222,64,28)) > 100,"enabled settings switch is mint on screen")
	check(count_near(settings,Palette.WHITE,0.04,Rect2i(1029,222,27,28)) > 100,"enabled settings switch has its white knob on the right")
	save_frame(settings,"settings")

	for panel in ["help","credits","pause","confirm"]:
		game.screen = ""
		game.clock.phase = Regatta.Phase.ATTRACT
		match panel:
			"help","credits","confirm": game.screen = panel
			"pause": game.clock.phase = Regatta.Phase.PAUSED
		game._sync_buttons()
		var image: Image = await render(viewport,game)
		images[panel] = image
		var header_bounds := Rect2i(123,131,1034,68)
		if panel == "pause":
			header_bounds = Rect2i(303,196,674,68)
		check(count_near(image,Palette.SUN,0.08,header_bounds) > 500,"%s panel has a visible sun header" % panel)
		if panel == "help":
			check(count_near(image,Palette.NAVY,0.12,Rect2i(172,300,10,126)) == 0,"the three steps start in one straight column")
		save_frame(image,panel)
		game.clock.phase = Regatta.Phase.ATTRACT

	game.screen = ""
	game.clock.phase = Regatta.Phase.PAUSED
	game._sync_buttons()
	var pause: Image = images["pause"]
	check(count_near(pause,Palette.TOMATO,0.12,Rect2i(528,478,224,52)) > 500,"danger button tomato fill is rendered")

	game.screen = ""
	game.clock.phase = Regatta.Phase.RESULTS
	game._sync_buttons()
	game.postcard.summary = {"points":760,"centered":7,"caught":8,"nearest":1.0,"distance":9.0}
	game.postcard.records.clear()
	game.postcard.records.append({"points":100})
	game.postcard.qr_rows.clear()
	var qr_row := ""
	for column in range(49):
		qr_row += "1"
	for row in range(49):
		game.postcard.qr_rows.append(qr_row)
	game.postcard.reduced = true
	game.postcard.visible = true
	var results: Image = await render(viewport,game)
	images["results"] = results
	check(near_color(results.get_pixel(160,100),Palette.CREAM,0.12),"results card cream paper is visible")
	check(count_near(results,Palette.TOMATO,0.08,Rect2i(150,78,980,15)) > 30,"results card has a visible scalloped stamp border")
	check(count_near(results,Color.BLACK,0.04,Rect2i(753,365,171,171)) > 500,"results QR modules remain black on white")
	check(count_near(results,Palette.NAVY,0.10,Rect2i(598,358,480,7)) == 0,"the names of the stops end above the QR box")
	check(count_near(results,Palette.WHITE,0.10,Rect2i(466,473,64,64)) > 100,"results mascot image is visible at bottom left")
	check(count_near(results,Palette.SUN,0.10,Rect2i(170,360,240,10)) > 30,"results score has a visible sun underline")
	save_frame(results,"results")

	if failures.is_empty():
		print("%d checks, 0 failures" % checks)
	else:
		for failure in failures:
			print("FAIL: " + failure)
		print("%d checks, %d failures" % [checks,failures.size()])
	finished.emit(0 if failures.is_empty() else 1)