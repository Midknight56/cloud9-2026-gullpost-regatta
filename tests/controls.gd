extends SceneTree

const Main = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")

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

func _run() -> void:
	var game = Main.instantiate()
	root.add_child(game)
	game.audio.set_enabled(false)
	await process_frame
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
	game.clock.attract()
	game._input(key(KEY_SPACE))
	check(game.clock.phase == Regatta.Phase.CUE,"primary keyboard starts a new run")
	var now := Time.get_ticks_usec()
	game.clock.epoch_us = now - 2200000
	game.clock.last_frame_us = now - 2200000
	for advance in range(22):
		game.clock.frame(now - 2100000 + advance * 100000)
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
	print("%d injected control checks, %d failures" % [checks,failures.size()])
	for detail in failures:
		printerr(detail)
	quit(0 if failures.is_empty() else 1)
