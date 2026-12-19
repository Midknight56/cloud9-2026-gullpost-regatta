extends SceneTree

const Ink = preload("res://art/StageInk.gd")
const Palette = preload("res://art/Palette.gd")
const Main = preload("res://ui/Main.tscn")

class SurfaceProbe:
	extends "res://art/Wayfinding.gd"
	const Colors = preload("res://art/Palette.gd")

	func _draw() -> void:
		surface(Rect2(10,10,120,80))
		surface(Rect2(150,10,120,80),Colors.CREAM,5,22,8)
		surface(Rect2(290,10,150,90),Colors.SKY,10,30,12)
		say("Gullpost",48,67,24,Colors.NAVY,true,true)

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	if DisplayServer.get_name() != "headless":
		_quiet_window(Vector2i(1,1))
	call_deferred("_run")

func _quiet_window(size: Vector2i) -> void:
	AudioServer.set_bus_mute(0,true)
	DisplayServer.window_set_size(size)
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_NO_FOCUS,true)
	var position := Vector2i(-2016,32)
	DisplayServer.window_set_position(position)
	print("quiet_window: %d screens, window %s at %s" % [DisplayServer.get_screen_count(),size,DisplayServer.window_get_position()])

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func _check_font(font: Font, label: String) -> void:
	check(font is FontFile,"%s is a FontFile" % label)
	for character in ["A","g","0","1","2","3","4","5","6","7","8","9","·","…","+","/"]:
		check(font.has_char(character.unicode_at(0)),"%s contains %s" % [label,character])

func _run() -> void:
	var display: Font = Ink.display_font()
	var regular: Font = Ink.text_font(500)
	var medium: Font = Ink.text_font(600)
	var bold: Font = Ink.text_font(700)
	_check_font(display,"display font")
	_check_font(regular,"Fredoka 500")
	_check_font(medium,"Fredoka 600")
	_check_font(bold,"Fredoka 700")
	check(regular != medium and medium != bold and regular != bold,"text weights are separate font resources")
	check(Ink._load_font("res://art/fonts/missing-look-font.ttf") == ThemeDB.fallback_font,"missing font falls back to ThemeDB")

	for pair in [
		[Palette.NAVY,Palette.WHITE,4.5,"navy on white"],
		[Palette.NAVY,Palette.CREAM,4.5,"navy on cream"],
		[Palette.NAVY,Palette.SUN,4.5,"navy on sun"],
		[Palette.NAVY,Palette.MINT,4.5,"navy on mint"],
		[Palette.WHITE,Palette.NAVY,4.5,"white on navy"],
		[Palette.WHITE,Palette.TOMATO,3.0,"large white text on tomato"]
	]:
		check(Palette.contrast(pair[0],pair[1]) >= float(pair[2]),"contrast passes: %s" % pair[3])

	var viewport := SubViewport.new()
	viewport.size = Vector2i(480,160)
	viewport.transparent_bg = false
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var probe := SurfaceProbe.new()
	viewport.add_child(probe)
	for frame in range(3):
		await process_frame
	if DisplayServer.get_name() == "headless":
		check(true,"headless pixel capture is checked by the real renderer run")
	else:
		var image: Image = viewport.get_texture().get_image()
		check(image != null,"sticker SubViewport renders a pixel image")
		if image != null:
			check(image.get_pixel(70,30).is_equal_approx(Palette.WHITE),"default sticker fill is white on screen")
			check(image.get_pixel(70,12).is_equal_approx(Palette.NAVY),"default sticker border is navy on screen")
			check(image.get_pixel(70,95).is_equal_approx(Palette.NAVY),"default sticker has hard navy shadow below")
			check(image.get_pixel(210,30).is_equal_approx(Palette.CREAM),"second sticker size draws its fill")
			check(image.get_pixel(365,35).is_equal_approx(Palette.SKY),"third sticker size draws its fill")
			var navy_title_pixels := 0
			for y in range(35,75):
				for x in range(35,180):
					var pixel := image.get_pixel(x,y)
					if pixel.r < 0.2 and pixel.g < 0.25 and pixel.b < 0.45:
						navy_title_pixels += 1
			check(navy_title_pixels > 0,"title text renders navy in the title area")
	viewport.queue_free()

	var game_viewport := SubViewport.new()
	game_viewport.size = Vector2i(1280,720)
	game_viewport.transparent_bg = false
	game_viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(game_viewport)
	var game = Main.instantiate()
	game_viewport.add_child(game)
	game.audio.set_enabled(false)
	game.audio.set_music(false)
	for frame in range(3):
		await process_frame
	var skill: String = game.title_copy()["skill"]
	var skill_lines: Array[String] = game._wrap_panel_text(skill,352,22)
	check(skill_lines.size() == 2 and " ".join(skill_lines) == skill,"title skill wraps to exactly two complete lines at 22 px and 352 px")
	for line in skill_lines:
		check(game.heavy.get_string_size(line,HORIZONTAL_ALIGNMENT_LEFT,-1,22).x <= 352,"title skill line fits 352 px")
	if DisplayServer.get_name() == "headless":
		check(true,"headless title pixel capture is checked by the real renderer run")
	else:
		var game_image: Image = game_viewport.get_texture().get_image()
		check(game_image != null,"title SubViewport renders a pixel image")
		if game_image != null:
			check(game_image.get_pixel(80,290).is_equal_approx(Palette.WHITE),"title sticker fill is white on screen")
			check(game_image.get_pixel(200,80).is_equal_approx(Palette.NAVY),"title sticker border is navy on screen")
			var rendered_title_pixels := 0
			for y in range(130,275):
				for x in range(48,330):
					var pixel := game_image.get_pixel(x,y)
					if pixel.r < 0.2 and pixel.g < 0.25 and pixel.b < 0.45:
						rendered_title_pixels += 1
			check(rendered_title_pixels > 0,"actual title text renders navy where the title sits")
	var help_line := "Lead the target. The same timing as a skillshot."
	check(Ink.text_font(600).get_string_size(help_line,HORIZONTAL_ALIGNMENT_LEFT,-1,18).x <= 1018,"help line fits its panel and remains drawable")
	check(game.heavy == Ink.text_font(700),"game heavy font is Fredoka 700")
	for key: String in game.buttons:
		var button: Button = game.buttons[key]
		var text_width: float = game.heavy.get_string_size(button.text,HORIZONTAL_ALIGNMENT_LEFT,-1,20).x
		check(text_width <= button.size.x - 16,"%s button text fits with 8 px side padding" % key)
		var button_style := button.get_theme_stylebox("normal") as StyleBoxFlat
		check(button_style.content_margin_left >= 8 and button_style.content_margin_right >= 8,"%s button style has 8 px text padding" % key)
	game_viewport.queue_free()

	var exit_code := 0
	if failures.is_empty():
		print("%d checks, 0 failures" % checks)
	else:
		for failure in failures:
			push_error(failure)
		print("%d checks, %d failures" % [checks,failures.size()])
		exit_code = 1
	if "--hold-window" in OS.get_cmdline_user_args():
		await create_timer(20.0).timeout
	quit(exit_code)