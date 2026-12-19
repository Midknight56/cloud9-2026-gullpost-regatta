extends SceneTree

const Ink = preload("res://art/StageInk.gd")
const Palette = preload("res://art/Palette.gd")
const Harbor = preload("res://art/Harbor.gd")
const Postcard = preload("res://ui/Postcard.gd")
const Controls = preload("res://ui/Controls.gd")
const Main = preload("res://ui/Main.tscn")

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

	for status in ["sealed","caught","missed","pending"]:
		var text_color: Color = Postcard.stamp_text_color(status)
		check(Palette.contrast(text_color,Palette.CREAM) >= 4.5,"%s stamp text has 4.5:1 contrast on cream" % status)
	var number_color: Color = Controls.unscored_stop_text_color()
	check(Palette.contrast(number_color,Palette.WHITE) >= 4.5,"unscored stop number has 4.5:1 contrast on white")
	for sample in ["0","+60","+100"]:
		var center_x := 640.0
		var drawn_width: float = Ink.display_font().get_string_size(sample,HORIZONTAL_ALIGNMENT_LEFT,-1,40).x
		var popup_left := Harbor.score_popup_left(center_x,sample,40)
		check(absf((center_x-popup_left)-drawn_width/2.0) <= 1.0,"%s popup is centered using its drawn font" % sample)

	var game = Main.instantiate()
	root.add_child(game)
	game.audio.set_enabled(false)
	game.audio.set_music(false)
	for frame in range(3):
		await process_frame
	var skill: String = game.title_copy()["skill"]
	var skill_lines: Array[String] = game._wrap_panel_text(skill,352,22)
	check(skill_lines.size() == 2 and " ".join(skill_lines) == skill,"title skill wraps to exactly two complete lines at 22 px and 352 px")
	for line in skill_lines:
		check(game.heavy.get_string_size(line,HORIZONTAL_ALIGNMENT_LEFT,-1,22).x <= 352,"title skill line fits 352 px")
	var help_line := "Lead the target. The same timing as a skillshot."
	check(Ink.text_font(600).get_string_size(help_line,HORIZONTAL_ALIGNMENT_LEFT,-1,18).x <= 1018,"help line fits its panel and remains drawable")
	check(game.heavy == Ink.text_font(700),"game heavy font is Fredoka 700")
	for key: String in game.buttons:
		var button: Button = game.buttons[key]
		var text_width: float = game.heavy.get_string_size(button.text,HORIZONTAL_ALIGNMENT_LEFT,-1,20).x
		check(text_width <= button.size.x - 16,"%s button text fits with 8 px side padding" % key)
		var button_style := button.get_theme_stylebox("normal") as StyleBoxFlat
		check(button_style.content_margin_left >= 8 and button_style.content_margin_right >= 8,"%s button style has 8 px text padding" % key)
	game.queue_free()
	await process_frame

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