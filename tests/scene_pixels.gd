extends Node

signal finished(status: int)

const HarborScene = preload("res://ui/Harbor.tscn")
const Ink = preload("res://art/StageInk.gd")
const Palette = preload("res://art/Palette.gd")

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

func render_stage(viewport: SubViewport, stage: Node2D, failed_picture: String = "") -> Image:
	Ink.plates.clear()
	if not failed_picture.is_empty():
		Ink.plates[failed_picture] = null
	stage.queue_redraw()
	stage.get_node("Scenery").queue_redraw()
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
	var stage := HarborScene.instantiate() as Node2D
	viewport.add_child(stage)
	stage.motion = false
	stage.has_bag = false
	stage.bag_position = Vector2.ZERO
	stage.still = true
	stage.outcome = {"ferry":640.0}
	await get_tree().process_frame
	RenderingServer.force_draw()
	if not await wait_for_renderer(frames_before,viewport):
		printerr("NO RENDERER")
		finished.emit(2)
		return

	var normal_frame := await render_stage(viewport,stage)
	check(not normal_frame.is_empty() and normal_frame.get_width() == 1280 and normal_frame.get_height() == 720,
		"scene test renders a 1280x720 Image frame")
	if normal_frame.get_width() == 1280 and normal_frame.get_height() == 720:
		var harbor_texture := load("res://art/harbor-c.png") as Texture2D
		var harbor_pixels := harbor_texture.get_image()
		check(near_color(normal_frame.get_pixel(10,10),harbor_pixels.get_pixel(15,15)),"harbour plate sky pixel appears on screen")
		check(near_color(normal_frame.get_pixel(100,680),harbor_pixels.get_pixel(150,1020)),"harbour plate sea pixel appears on screen")
		var vector_color := Color("#9cb1a6")
		var rendered_vector_color := count_near(normal_frame,vector_color,0.015,Rect2i(0,300,1280,156))
		var source_vector_color := count_near(harbor_pixels,vector_color,0.015,Rect2i(0,450,1920,234))
		check(rendered_vector_color <= source_vector_color and rendered_vector_color < 100,
			"old vector landscape colour is absent while the harbour plate is on")
		check(near_color(normal_frame.get_pixel(700,545),Palette.WHITE,0.12),"new ferry deck colour is visible on the y=545 deck row")
		check(near_color(normal_frame.get_pixel(700,547),Palette.MINT,0.12),"mint ferry deck line continues below the y=545 top row")

	var failure_cases := [
		{"name":"harbour plate","path":"res://art/harbor-c.png"},
		{"name":"crane pier","path":"res://art/crane-pier-c.png"},
		{"name":"ferry","path":"res://art/ferry-c.png"},
		{"name":"standing gull","path":"res://art/gull-stand.png"}
	]
	for item: Dictionary in failure_cases:
		var fallback_frame := await render_stage(viewport,stage,item["path"])
		check(not fallback_frame.is_empty(),"single %s failure renders one frame" % item["name"])
		if fallback_frame.get_width() != 1280 or fallback_frame.get_height() != 720:
			continue
		match item["name"]:
			"harbour plate":
				var bay_texture := Ink.plate("res://art/bay.svg",Vector2(1920,648)) as Texture2D
				var bay_pixels := bay_texture.get_image()
				check(near_color(fallback_frame.get_pixel(10,100),bay_pixels.get_pixel(15,150)),
					"harbour plate fallback draws the old vector sky")
				check(near_color(fallback_frame.get_pixel(100,550),normal_frame.get_pixel(100,550)),
					"harbour plate fallback keeps the crane pier without layering a second quay")
			"crane pier":
				check(near_color(fallback_frame.get_pixel(340,300),Palette.STEEL,0.16),
					"crane pier fallback draws the old crane while the harbour plate remains")
				check(near_color(fallback_frame.get_pixel(700,545),normal_frame.get_pixel(700,545)),
					"crane fallback leaves the new ferry deck unchanged")
			"ferry":
				check(count_near(fallback_frame,Color("#ac4a3b"),0.18,Rect2i(530,545,220,90)) > 100,
					"ferry fallback draws the old red hull")
				check(near_color(fallback_frame.get_pixel(10,10),normal_frame.get_pixel(10,10)),
					"ferry fallback leaves the harbour plate unchanged")
			"standing gull":
				check(count_near(fallback_frame,Palette.NAVY,0.12,Rect2i(460,20,106,115)) > 20,
					"standing gull fallback draws the old envelope carrying gull")
				check(near_color(fallback_frame.get_pixel(700,545),normal_frame.get_pixel(700,545)),
					"gull fallback leaves the new ferry unchanged")
	# The next suites share this cache: give them every picture back.
	Ink.plates.clear()

	if failures.is_empty():
		print("%d checks, 0 failures" % checks)
	else:
		for failure in failures:
			print("FAIL: " + failure)
		print("%d checks, %d failures" % [checks,failures.size()])
	finished.emit(0 if failures.is_empty() else 1)