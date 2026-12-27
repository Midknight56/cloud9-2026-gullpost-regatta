extends SceneTree

const Main = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")
const Course = preload("res://sim/Course.gd")
const Ink = preload("res://art/StageInk.gd")

class FakeBridge:
	extends RefCounted

	var finish_args: Array = []
	var qr_value := "{\"rows\":[\"101\",\"010\",\"111\"]}"
	var alias_value := "AF"
	var config_calls := 0
	var pending := 0
	var board_opens := true
	var last_payload := ""
	var config_value := "{\"name\":\"Test Booth\",\"accent\":\"#12ab34\",\"scoreToBeat\":42}"

	func config() -> String:
		config_calls += 1
		return config_value

	func finish(run: String, points: int, centered: int, caught: int, accepted: int, distance: float, stamps: String) -> void:
		finish_args = [run,points,centered,caught,accepted,distance,stamps]

	func qr(_run: String) -> String:
		return qr_value

	func alias(_run: String) -> String:
		return alias_value

	func register(_callback: Variant) -> void:
		pass

	func start(_practice: bool) -> String:
		if pending > 0:
			pending -= 1
			return "{\"pending\":true}"
		return "{\"run\":\"test-run\",\"alias\":\"Guest\",\"day\":\"Today\"}"

	func result(_run: String) -> String:
		return "Score saved"

	func board() -> bool:
		return board_opens

	func update(payload: String) -> void:
		last_payload = payload

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func joy(button: JoyButton, pressed: bool = true) -> InputEventJoypadButton:
	var event := InputEventJoypadButton.new()
	event.button_index = button
	event.device = 2
	event.pressed = pressed
	return event

func key(code: Key, pressed: bool = true) -> InputEventKey:
	var event := InputEventKey.new()
	event.physical_keycode = code
	event.pressed = pressed
	return event

func advance_to_play(game) -> void:
	var now := Time.get_ticks_usec()
	game.clock.epoch_us = now - 2200000
	game.clock.last_frame_us = now - 2200000
	for advance in range(22):
		game.clock.frame(now - 2100000 + advance * 100000)

func start_input(source: String, pressed: bool, point := Vector2(600,300)) -> InputEvent:
	if source == "mouse":
		var mouse := InputEventMouseButton.new()
		mouse.position = point
		mouse.global_position = point
		mouse.button_index = MOUSE_BUTTON_LEFT
		mouse.button_mask = MOUSE_BUTTON_MASK_LEFT if pressed else 0
		mouse.pressed = pressed
		return mouse
	if source == "touch":
		var touch := InputEventScreenTouch.new()
		touch.index = 3
		touch.position = point
		touch.pressed = pressed
		return touch
	var keyboard := key(KEY_ENTER,pressed)
	keyboard.keycode = KEY_ENTER
	return keyboard

func check_gui_starts(game) -> void:
	root.notify_mouse_entered()
	for entry in [
		["play",Regatta.Phase.ATTRACT], ["practice",Regatta.Phase.ATTRACT],
		["play",Regatta.Phase.RESULTS], ["practice",Regatta.Phase.RESULTS],
		["restart",Regatta.Phase.PAUSED], ["resume",Regatta.Phase.PAUSED]
	]:
		for source in ["mouse","touch","keyboard"]:
			game.clock.attract()
			if entry[1] == Regatta.Phase.RESULTS:
				game.clock.begin(0)
				for tick in range(1,421):
					game.clock.frame(tick * 100000)
			elif entry[1] == Regatta.Phase.PAUSED:
				game.clock.begin(Time.get_ticks_usec())
				game.clock.interrupt(Time.get_ticks_usec(),"Paused during cue")
			var button: Button = game.buttons[entry[0]]
			var label := "%s from %s via %s" % [button.text, Regatta.Phase.keys()[entry[1]], source]
			if source == "keyboard":
				button.grab_focus()
			root.push_input(start_input(source,true,button.get_global_rect().get_center()),true)
			var practice: bool = entry[0] in ["practice","resume"]
			check(game.clock.phase == Regatta.Phase.CUE and game.clock.practice == practice,label + " starts the right turn")
			advance_to_play(game)
			root.push_input(key(KEY_SPACE),true)
			check(game.clock.phase == Regatta.Phase.PLAY and game.clock.queued == -1 and game.clock.accepted == 0,label + " blocks Space while held")
			# Release away from the now-hidden button, with Space still held.
			root.push_input(start_input(source,false),true)
			root.push_input(key(KEY_KP_ENTER),true)
			check(game.clock.queued == -1 and game.clock.accepted == 0,label + " waits for all inputs to lift")
			root.push_input(key(KEY_KP_ENTER,false),true)
			root.push_input(key(KEY_SPACE,false),true)
			root.push_input(key(KEY_SPACE),true)
			check(game.clock.queued > 0,label + " allows a fresh press after release")
			root.push_input(key(KEY_SPACE,false),true)
	game.clock.attract()

func check_harbor_starts(game) -> void:
	var center := Vector2(root.size) / 2.0
	for source in ["mouse","touch"]:
		# Let Godot generate the companion mouse event for touch.
		Input.parse_input_event(start_input(source,true,center))
		Input.flush_buffered_events()
		check(game.clock.phase == Regatta.Phase.CUE and game.held_sources.size() == 1,source + " starts one hold in the harbor")
		advance_to_play(game)
		root.push_input(key(KEY_ENTER),true)
		check(game.clock.queued == -1,source + " harbor press blocks Enter")
		root.push_input(key(KEY_ENTER,false),true)
		Input.parse_input_event(start_input(source,false,center))
		Input.parse_input_event(start_input(source,true,center))
		Input.parse_input_event(start_input(source,false,center))
		Input.flush_buffered_events()
		check(game.clock.queued > 0 and game.held_sources.is_empty(),source + " harbor press drops after release")
		game.clock.attract()

func check_web_starts(game) -> void:
	for command in ["practice","resume","restart"]:
		game.clock.attract()
		if command != "practice":
			game.clock.begin(Time.get_ticks_usec())
			game.clock.interrupt(Time.get_ticks_usec(),"Paused during cue")
		game._web_event([command+"-down"])
		check(game.clock.phase == Regatta.Phase.CUE and game.clock.practice == (command != "restart"),command + " starts via portrait keyboard")
		advance_to_play(game)
		root.push_input(joy(JOY_BUTTON_A),true)
		root.push_input(joy(JOY_BUTTON_A,false),true)
		check(game.clock.phase == Regatta.Phase.PLAY and game.clock.queued == -1,command + " blocks controller while held")
		game._web_event(["up"])
		game._web_event(["down"])
		check(game.clock.queued > 0,command + " allows a fresh mobile tap")
		game._web_event(["up"])
	game.clock.attract()

func _run() -> void:
	var game = Main.instantiate()
	root.add_child(game)
	check_postmarks(game)
	check_prints()
	check_sound(game)
	game.audio.set_enabled(false)
	await process_frame
	check_gui_starts(game)
	check_harbor_starts(game)
	check_web_starts(game)
	game._input(joy(JOY_BUTTON_DPAD_RIGHT))
	check(root.gui_get_focus_owner() == game.buttons["play"],"controller menu focus starts at Play")
	game._input(joy(JOY_BUTTON_DPAD_RIGHT))
	check(root.gui_get_focus_owner() == game.buttons["practice"],"controller can choose practice")
	game._input(joy(JOY_BUTTON_A))
	check(game.clock.phase == Regatta.Phase.CUE and game.clock.practice,"controller selects practice")
	check(game.pad == 2,"starting controller is tracked")
	game._input(joy(JOY_BUTTON_A,false))
	game._pad_connection(2,false)
	check(game.clock.phase == Regatta.Phase.PAUSED and not game.clock.eligible,"disconnect interrupts and invalidates")
	game._input(joy(JOY_BUTTON_START))
	check(game.clock.phase == Regatta.Phase.CUE and game.clock.practice,"controller resumes inside practice")
	advance_to_play(game)
	game._input(joy(JOY_BUTTON_A))
	game._input(joy(JOY_BUTTON_A,false))
	check(game.clock.queued == -1,"held Start blocks the controller face button")
	game._web_event(["down"])
	game._web_event(["up"])
	check(game.clock.queued == -1,"releasing A keeps Start held against mobile taps")
	game._input(joy(JOY_BUTTON_START,false))
	game._input(joy(JOY_BUTTON_A))
	check(game.clock.queued > 0,"A drops after Start is released")
	game._input(joy(JOY_BUTTON_A,false))
	game.clock.attract()
	game._input(key(KEY_SPACE))
	check(game.clock.phase == Regatta.Phase.CUE,"primary keyboard starts a new run")
	advance_to_play(game)
	check(game.clock.phase == Regatta.Phase.PLAY,"cue advances through the normal game model")
	game._input(key(KEY_ENTER))
	check(game.clock.queued == -1,"a second key cannot drop while Start is held")
	game._input(key(KEY_ENTER,false))
	game._input(key(KEY_SPACE,false))
	game._input(key(KEY_ENTER))
	check(game.clock.queued > 0,"new key registration drops a bag")
	game._notification(NOTIFICATION_APPLICATION_FOCUS_OUT)
	check(game.held_sources.is_empty(),"focus loss releases all input sources")
	check(game.clock.queued == -1 and not game.clock.eligible,"focus loss clears the queued stamp")
	check(game.clock.phase == Regatta.Phase.PAUSED,"focus loss opens pause")
	game._notification(NOTIFICATION_APPLICATION_FOCUS_IN)
	game._input(joy(JOY_BUTTON_START))
	check(game.clock.phase == Regatta.Phase.PLAY and game.clock.practice,"practice resume uses the same delivery")
	game.clock.attract()
	game._action("help")
	check(game.screen == "help" and game.buttons["back"].visible,"help is usable from title")
	game._input(joy(JOY_BUTTON_B))
	check(game.screen.is_empty(),"controller back leaves the panel")

	game.clock.begin(1000000)
	game.held_sources["mouse"] = true
	game.pad = 2
	game.clock.frame(2000001)
	check(game.clock.phase == Regatta.Phase.PAUSED,"simulation stall opens the pause panel")
	check(game.held_sources.is_empty() and game.pad == -1,"simulation pause clears inputs and active controller")
	game._action("quit")
	check(game.screen == "confirm","discard can be canceled while paused")
	game.clock.frame(11251000)
	check(game.clock.phase == Regatta.Phase.ATTRACT and game.screen.is_empty(),"discard dialog expires with the paused turn")

	for panel in ["settings", "credits", "help"]:
		game.clock.begin(0)
		for tick in range(1,421):
			game.clock.frame(tick * 100000)
		if panel == "credits":
			game._action("settings")
		game._action(panel)
		check(game.screen == panel and not game.buttons["play"].visible,"results open " + panel)
		game.clock.frame(57000000)
		check(game.clock.phase == Regatta.Phase.ATTRACT and game.screen.is_empty() and game.buttons["play"].visible,"idle reset closes " + panel)
		game._input(key(KEY_SPACE))
		check(game.clock.phase == Regatta.Phase.CUE,"fresh start after " + panel)
		game._input(key(KEY_SPACE,false))
		game.clock.attract()

	game.clock.begin(0)
	for tick in range(1,420):
		game.clock.frame(tick*100000)
	game.held_sources["mouse"] = true
	game.pad = 2
	game.clock.frame(42000000)
	check(game.clock.phase == Regatta.Phase.RESULTS and game.held_sources.is_empty() and game.pad == -1,"results clear previous controls")
	game._input(key(KEY_ENTER))
	check(game.clock.phase == Regatta.Phase.CUE and game.held_sources.has("key-%d" % KEY_ENTER),"next guest starts with a fresh press")
	check_booth_bridge(game)
	check_stall(game)
	check_receipt(game)
	check_pause_corner(game)
	check_words(game)
	print("%d injected control checks, %d failures" % [checks,failures.size()])
	for detail in failures:
		printerr(detail)
	quit(0 if failures.is_empty() else 1)

func check_booth_bridge(game) -> void:
	check(game.has_method("title_copy"),"title draw data is exposed for booth checks")
	if game.has_method("title_copy"):
		var title: Dictionary = game.title_copy()
		check(title.get("skill","") == "Lead the target. The same timing as a skillshot.","title includes the skill line")
		check(title.get("booth","") == "Cloud9 x JetBrains booth","default booth name is in title draw data")
		var skill_lines: Array = game._wrap_panel_text(title["skill"],352,22)
		check(skill_lines.size() == 2 and " ".join(skill_lines) == title["skill"],"title skill wraps to two complete lines")
		for line in skill_lines:
			check(game.heavy.get_string_size(line,HORIZONTAL_ALIGNMENT_LEFT,-1,22).x <= 352,"title skill line fits the panel")
	check(game.has_method("_bridge_has"),"bridge method guard is available for the fake bridge")
	if not game.has_method("_bridge_has"):
		return
	var fake := FakeBridge.new()
	game.bridge = fake
	game._read_booth_config()
	check(game.booth_name == "Test Booth" and game.booth_accent == Color("#12ab34") and game.score_to_beat == 42,
		"booth config values are read: %s %s %d" % [game.booth_name,game.booth_accent.to_html(),game.score_to_beat])
	fake.config_value = "{\"name\":17,\"accent\":\"bad\",\"scoreToBeat\":42.5}"
	game._read_booth_config()
	check(game.booth_name == "Test Booth" and game.booth_accent == Color("#12ab34") and game.score_to_beat == 42,
		"invalid booth config values are ignored")
	fake.config_value = "{\"name\":\"Test Booth\",\"accent\":\"#12ab34\",\"scoreToBeat\":42}"
	if game.has_method("title_copy"):
		var configured_title: Dictionary = game.title_copy()
		check(configured_title.get("booth","") == "Test Booth","configured booth name appears in title draw data")
	game.postcard.qr_rows.append("old")
	game._begin(false)
	check(fake.config_calls == 3 and game.postcard.qr_rows.is_empty(),"new turns reread config and reset QR rows")
	game.active_run = "test-run"
	game.alias_text = "Guest"
	game.clock.slots.clear()
	game.clock.slots.append({"points":60,"error":2.3456,"at":0.0})
	game.clock.accepted = 1
	game.clock.practice = false
	game.clock.eligible = true
	game.clock.phase = Regatta.Phase.RESULTS
	game._changed(Regatta.Phase.RESULTS)
	check(fake.finish_args.size() == 7,"finish receives seven arguments")
	if fake.finish_args.size() == 7:
		check(fake.finish_args[0] == "test-run" and fake.finish_args[1] == 60,"finish preserves the run and score")
		check(is_equal_approx(float(fake.finish_args[5]),2.346),"finish sends rounded distance")
		check(fake.finish_args[6] == "60,0,0,0,0,0,0,0","finish sends all eight stamps")
	game._poll_bridge()
	check(game.alias_text == "AF" and game.postcard.alias_text == "AF","bridge alias updates the postcard")
	check(game.postcard.qr_rows == ["101","010","111"],"bridge QR rows reach the postcard")
	# Initials are saved after the first code is drawn. The code must follow the new name.
	fake.alias_value = "ABC"
	fake.qr_value = "{\"rows\":[\"111\",\"000\",\"111\"]}"
	game._poll_bridge()
	check(game.postcard.alias_text == "ABC" and game.postcard.qr_rows == ["111","000","111"],
		"the QR code changes when the guest adds initials")
	fake.qr_value = ""
	var has_qr_decoder: bool = game.has_method("_decode_qr_rows")
	check(has_qr_decoder,"bridge exposes a QR decoder for the empty response")
	if has_qr_decoder:
		var waiting_rows = game.call("_decode_qr_rows",fake.qr_value)
		check(waiting_rows == [],"empty QR response waits without parsing")
	fake.qr_value = "{\"rows\":[\"101\",\"010\",\"111\"]}"
	check(game.postcard.booth_name == "Test Booth" and game.postcard.score_to_beat == 42,
		"booth details reach the postcard")
	# The booth file can arrive after the title is drawn. The page then sends "config".
	fake.config_value = "{\"name\":\"Late Booth\",\"accent\":\"#12ab34\",\"scoreToBeat\":42}"
	game._web_event(["config"])
	check(game.title_copy().get("booth","") == "Late Booth","a booth file that arrives late reaches the title")
	check_seat(game,fake)
	game.bridge = null
	game.clock.attract()
	game.clock.slots.clear()
	game.clock.accepted = 0
	game.postcard.qr_rows.clear()

# The first press of a fast guest comes before the browser has given this window the play seat.
func check_seat(game, fake: FakeBridge) -> void:
	game.clock.attract()
	check("Then one tap drops one bag." in fake.last_payload,"the page tells how to play in one plain line: " + fake.last_payload)
	fake.pending = 2
	game._begin(false)
	check(game.clock.phase == Regatta.Phase.ATTRACT and game.board_note != "Play in the first game tab.",
		"a press before the seat is known does not name another tab: " + game.board_note)
	game._process(0.016)
	game._process(0.016)
	check(game.clock.phase == Regatta.Phase.CUE and not game.clock.practice and game.board_note == "","the turn starts by itself when the seat is known")
	game.clock.attract()
	fake.pending = 1
	game._begin(true)
	game._process(0.016)
	check(game.clock.phase == Regatta.Phase.CUE and game.clock.practice,"a practice turn waits for the seat too")
	# The phone ends a turn with its own two buttons.
	game._web_event(["quit"])
	check(game.screen == "" and game.clock.phase == Regatta.Phase.CUE,"a running turn has no End turn")
	game._web_event(["pause"])
	game._web_event(["confirm"])
	check(game.clock.phase == Regatta.Phase.PAUSED,"a turn ends only after the question")
	game._web_event(["quit"])
	check(game.screen == "confirm","End turn asks first")
	game._web_event(["confirm"])
	check(game.clock.phase == Regatta.Phase.ATTRACT and game.screen == "","End this turn goes to the title")
	game._action("board")
	check(game.board_note == "","an open scoreboard needs no note")
	fake.board_opens = false
	game._action("board")
	check(game.board_note == "Open the scoreboard at the top.","a browser that opens no tab gets the note")
	game.board_note = ""

func check_postmarks(game) -> void:
	check(game.ghost_tick == 243,"demonstration release matches G01")
	check(game.ghost_hit.points == 100,"demonstration shows a center delivery")
	check(game.ghost_hit.at > game.ghost_flight.release_time,"the stamp waits for contact")
	game.animation = game.ghost_flight.release_time+0.08
	game._process(0)
	check(not game.stage.has_bag and game.stage.wing_fold > 0.99,"wing folds once")
	game.animation = game.ghost_hit.at-0.001
	game._process(0)
	check(not game.stage.still and game.stage.wing_fold == 0,"flight stays clear before contact")
	game.animation += 0.0011
	game._process(0)
	check(game.stage.still and game.stage.outcome.points == 100,"ghost contact triggers the stamp")
	check(game.clock.slots.is_empty() and not game.audio.ambience.playing,"demo is silent and unscored")
	game.reduce_motion = true
	game.animation = game.ghost_flight.release_time+0.08
	game._process(0)
	check(game.stage.wing_fold == 0 and not game.stage.motion,"reduced motion skips the wing fold")
	game.reduce_motion = false
	var sheet: Texture2D = game.stage.landmarks()
	if OS.get_environment("GULLPOST_NO_ATLAS") == "1":
		check(sheet == null,"disposable export uses drawn skyline without the atlas")
		return
	check(sheet != null,"shared stop atlas loads")
	if sheet:
		var pixels := sheet.get_image()
		for cell in range(8):
			var cut := pixels.get_region(Rect2i((cell % 4)*512,floori(cell/4.0)*512,512,512))
			var bounds := cut.get_used_rect()
			check(bounds.size.x > 300 and bounds.size.y > 300,"stop %d is visible" % (cell+1))
			check(bounds.end.y == 480 and bounds.position.x > 0 and bounds.end.x < 512,
				"stop %d has a shared baseline and clear margins" % (cell+1))

func check_prints() -> void:
	var bare := OS.get_environment("GULLPOST_BARE") == "1"
	var sizes := {"gull":Vector2(1024,768),"wing":Vector2(608,384),
		"bay":Vector2(1920,648),"piles":Vector2(912,240),"quay":Vector2(912,240),
		"hull":Vector2(1120,256)}
	for part: String in sizes:
		var file := "res://art/"+part+".svg"
		var texture := Ink.plate(file,sizes[part])
		check((texture == null) == bare,part+" availability and dimensions")
		if not texture:
			continue
		var image := texture.get_image()
		check(image.has_mipmaps(),part+" samples are filtered at booth size")
		var bounds := image.get_used_rect()
		check(bounds.get_area() > 10000,part+" has painted pixels")
		if part in ["bay","hull"]:
			check(bounds.size == image.get_size() and image.get_pixel(0,0).a > 0.99,part+" full bleed")
		else:
			check(image.get_pixel(0,0).a == 0 and image.get_pixel(image.get_width()-1,0).a == 0,part+" clear matte")
		if part in ["gull","wing","quay","piles"]:
			Ink.plates[file] = null
			check(not Ink.printed_gull() if part in ["gull","wing"] else not Ink.printed_quay(),
				"missing "+part+" uses complete drawn fallback")
			Ink.plates[file] = texture
	check(Ink.printed_gull() != bare,"gull and wing load together")
	check(Ink.printed_quay() != bare,"deck and posts load together")

func check_sound(game) -> void:
	var sound = game.audio
	sound.set_enabled(true)
	sound.set_music(true)
	var durations := {"bell":600,"drop":140,"seal":350,"catch":290,"miss":420,"timeout":160,"last":760}
	for key: String in durations:
		var cue: AudioStreamWAV = sound.voices[key].stream
		check(absf(cue.get_length()*1000-durations[key]) < 0.05,key+" duration")
		check(cue.mix_rate == 22050 and not cue.stereo and cue.format == AudioStreamWAV.FORMAT_16_BITS,key+" format")
		check(sound.voices[key].volume_db == -12,key+" gain")
	check(sound.voices.miss.stream.data != sound.voices.timeout.stream.data,"late and splash are distinct")
	var water: AudioStreamWAV = sound.ambience.stream
	check(water.loop_mode == AudioStreamWAV.LOOP_FORWARD and water.loop_end == 66150,"three-second surf loop")
	check(water.data.decode_s16(0) == 0 and water.data.decode_s16(water.data.size()-2) == 0,"loop endpoints meet at zero")
	var pool: int = sound.get_child_count()
	for turn in range(2):
		sound.sound("bell")
		sound.sound("drop")
		check(sound.voices.bell.playing and sound.voices.drop.playing,"concurrent first drop and bell")
		for slot in range(8):
			for beat in range(8):
				sound.beat(slot,beat*75)
				check(sound.last_beat == slot*8+beat,"separate music clock")
				var note: int = sound.TUNE[slot][beat]
				if note:
					check((sound.pluck if note>0 else sound.reed).stream == sound.notes[note],"correct phrase")
		sound.sound("seal")
		check(sound.pluck.volume_db == -32 and sound.reed.volume_db == -32,"impact ducks the tune by 6 dB")
		sound._process(0.25)
		check(sound.pluck.volume_db == -26 and sound.reed.volume_db == -26,"duck recovers")
		sound.sound("last")
		check(not sound.pluck.playing and not sound.reed.playing,"postcard ends the tune")
		sound.silence(true)
		sound._process(0.09)
		check(not sound.ambience.playing and not sound.voices.last.playing,"fade and feedback finish")
		check(sound.get_child_count() == pool,"turn %d leaves player count fixed" % (turn+1))
	sound.set_music(false)
	sound.beat(0,0)
	game._result({"points":0,"timeout":true})
	check(not sound.pluck.playing and sound.voices.timeout.playing and sound.ambience.playing,"effects-only mode")
	sound.set_enabled(false)
	sound.set_music(true)
	sound.beat(0,0)
	sound.sound("seal")
	for voice in sound.get_children():
		check(not voice.playing,"master mute overrides all voices")

# A guest reads these words in a second. Each line says what to do now, or what the number is.
func check_words(game) -> void:
	# The postcard slides up into its place when it opens, and then it stands still until the title returns.
	var slides: Array = [15.0,14.88,14.76,8.0,7.9,0.0].map(func(left: float) -> float: return snappedf(game.postcard.slide(left),0.01))
	check(slides == [32.0,8.0,0.0,0.0,0.0,0.0],"the postcard slides in once: %s" % str(slides))
	for method in ["cue_text","cheer_text"]:
		check(game.has_method(method),method + " is exposed for the word checks")
	check(game.postcard.has_method("overboard_text"),"overboard_text is exposed for the word checks")
	if not game.has_method("cue_text") or not game.has_method("cheer_text") or not game.postcard.has_method("overboard_text"):
		return
	game.held_sources.clear()
	var free_hands: String = game.cue_text()
	check(free_hands == "Press once to drop the bag","with free hands the start card says what a press does: " + free_hands)
	game.held_sources["mouse"] = true
	var held: String = game.cue_text()
	check(held == "Let go, then press once to drop","with a held control the start card says to let go first: " + held)
	game.held_sources.clear()
	for line in [free_hands,held]:
		check(game.heavy.get_string_size(line,HORIZONTAL_ALIGNMENT_LEFT,-1,23).x <= 404,"the start card holds: " + line)
	check(game.cheer_text({"points":100,"error":1.0}) == "PERFECT AIM","a sealed hatch keeps its praise")
	check(game.cheer_text({"points":60,"error":40.0}) == "STEADY HAND","a deck catch keeps its praise")
	# After a miss the gull says which way to move the press. The nearest catch of the same ferry must lie that way.
	for slot in range(Course.STOPS.size()):
		var caught := range(1,Course.RELEASE_TICKS+1).filter(func(at: int) -> bool: return int(Course.contact(slot,Course.bag(slot,at*Course.STEP),0,1,false,game.difficulty)["points"]) > 0)
		var wrong: Array[String] = []
		var misses := 0
		for at in range(1,Course.RELEASE_TICKS+1,2):
			if caught.has(at):
				continue
			misses += 1
			var gaps: Array = caught.map(func(good: int) -> int: return absi(good-at))
			var said: String = game.cheer_text({"points":0,"error":90.0,"slot":slot,"tick":at})
			var way: int = {"PRESS SOONER":-1,"PRESS LATER":1}.get(said,0)
			if way == 0 or not caught.has(at+way*int(gaps.min())):
				wrong.append("%d %s" % [at,said])
		check(misses > 20 and wrong.is_empty(),"%s: advice after %d misses, wrong: %s" % [Course.NAMES[slot],misses,", ".join(wrong.slice(0,4))])
	check(game.cheer_text({"points":0,"timeout":true}) == "PRESS SOONER","a bag that was never dropped gets advice")
	check(game.postcard.overboard_text(66.04) == "Closest overboard bag  66.0 units","the postcard names the bag that the number is about")

func check_pause_corner(game) -> void:
	# The pause button is a circle inside a 66 x 66 square. Only the circle may swallow a tap.
	game.held_sources.clear()
	game.screen = ""
	game.foreground = true
	# A tap reads the real clock, so this turn starts 2 seconds before now. A turn that starts at 0 fails on a slow PC.
	var start := Time.get_ticks_usec() - 2000000
	game.clock.begin(start)
	for tick in range(1,21):
		game.clock.frame(start + tick*100000)
	var pause: Button = game.buttons.pause
	game._unhandled_input(start_input("mouse",true,pause.position+Vector2(4,4)))
	check(game.held_sources.has("mouse"),"a tap in the corner of the pause square, outside the round button, is a play tap")
	game.held_sources.clear()
	game._unhandled_input(start_input("mouse",true,pause.position+pause.size/2.0))
	check(not game.held_sources.has("mouse"),"a tap on the round pause button never counts as a play tap")
	game.held_sources.clear()

func check_stall(game) -> void:
	# A busy PC can hold one picture for a moment. The run waits for it, stays ranked and takes the next drop.
	game.clock.begin(0)
	for tick in range(1,31):
		game.clock.frame(tick*100000)
	check(game.clock.phase == Regatta.Phase.PLAY and game.clock.slot_tick == 120,"one second into the first ferry")
	game.clock.frame(3900000)
	check(game.clock.phase == Regatta.Phase.PLAY and game.clock.eligible,"a stall of 0.9 seconds keeps the ranked run")
	check(game.clock.slot_tick == 150,"the run waits for a slow picture")
	check(game.clock.press(3900000) and game.clock.queued == 151,"the drop after a stall counts where the bag hangs")
	game.clock.attract()

func check_receipt(game) -> void:
	game.held_sources.clear()
	game.screen = ""
	game.foreground = true
	game.clock.begin(0)
	for tick in range(1,21):
		game.clock.frame(tick*100000)
	check(game._can_prompt() and game._receipt().is_empty(),"first ready bag has no prior grade")
	check(not game.buttons.pause._has_point(Vector2.ONE) and game.buttons.pause._has_point(Vector2(33,33)),"round pause target")
	game._unhandled_input(start_input("mouse",true,Vector2(347,666)))
	check(game.clock.queued == -1,"route badge cannot drop")
	game.held_sources["mouse"] = true
	check(not game._can_prompt(),"held control hides prompt")
	game.held_sources.clear()
	for tick in range(21,40):
		game.clock.frame(tick*100000)
	check(game.clock.press(3950000) and not game._can_prompt(),"queue hides prompt")
	for tick in range(40,52):
		game.clock.frame(tick*100000)
	check(not game.clock.press(5100000) and not game._can_prompt(),"contact lock ignores second input")
	for tick in range(52,79):
		game.clock.frame(tick*100000)
	check(game.clock.press(7818000),"second drop accepted")
	for tick in range(79,146):
		game.clock.frame(tick*100000)
	check(game.clock.slot == 2 and game._receipt().get("slot") == 1 and game._receipt().get("points") == 60,"old lantern receipt on the next stop")
	check(game.clock.score().points == 160 and game._can_prompt(),"one score and next bag")
	game.clock.interrupt(14500000,"test")
	check(not game._can_prompt() and game._receipt().is_empty(),"pause clears overlays")
	game.clock.resume(14600000)
	check(game._receipt().get("points") == 60 and game._can_prompt(),"resume rebuilds receipt")
	check(game.clock.press(14600000) and game._receipt().is_empty(),"new press clears prior feedback")
	game.clock.begin(0)
	for tick in range(1,55):
		game.clock.frame(tick*100000)
	game.clock.frame(5499999)
	check(game._can_prompt(),"last legal tick shows call")
	game.clock.frame(5500000)
	check(not game._can_prompt() and game._distance(game._receipt()) == "No bag released","timeout hides call and distance")
	var was_contrast: bool = game.contrast
	game.contrast = false
	var usual: String = game.points_line()
	game.contrast = true
	check(usual == "YELLOW HATCH 100  /  GREEN DECK 60" and game.points_line() == "YELLOW HATCH 100  /  WHITE DECK 60","the points line names the colour that the deck has")
	game.contrast = was_contrast
	game.clock.attract()
	check(game._receipt().is_empty(),"title has no stale grade")
