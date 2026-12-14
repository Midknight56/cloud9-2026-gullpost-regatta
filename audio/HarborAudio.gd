extends Node

# Two 4/4 bars per stop at 96 BPM. Positive MIDI keys pluck, negative keys
# answer on the reed. No landing data enters the score.
const TUNE := [
	[62,66,69,71,64,0,-69,0], [66,64,62,0,-64,-66,69,0],
	[-50,0,-54,-57,-59,0,-52,0], [57,62,66,0,64,62,-57,0],
	[62,0,0,69,0,0,-66,0], [59,0,0,64,0,0,-62,0],
	[62,64,66,69,-71,0,-69,0], [66,64,62,0,-57,0,-62,0]
]
const BEAT_TICKS := 75 # 120 Hz * 60 / 96
const MUSIC_DB := -26.0
var voices: Dictionary = {}
var notes: Dictionary = {}
var pluck: AudioStreamPlayer
var reed: AudioStreamPlayer
var ambience: AudioStreamPlayer
var enabled := true
var music_enabled := true
var last_beat := -1
var duck_left := 0.0
var fade_left := 0.0

func voice(gain: float, stream: AudioStreamWAV = null) -> AudioStreamPlayer:
	var player := AudioStreamPlayer.new()
	player.volume_db = gain
	player.stream = stream
	add_child(player)
	return player

func _ready() -> void:
	voices["bell"] = voice(-12,tone([518.0,780.0,1047.0],0.60,"bell"))
	voices["drop"] = voice(-12,tone([385.0,580.0],0.14,"drop"))
	voices["seal"] = voice(-12,tone([659.0,988.0,1318.0],0.35,"bell"))
	voices["catch"] = voice(-12,tone([440.0,660.0],0.29,"bell"))
	voices["miss"] = voice(-12,tone([46.0,86.0],0.42,"surf"))
	voices["timeout"] = voice(-12,tone([182.0,397.0,875.0],0.16,"wood"))
	voices["last"] = voice(-12,tone([330.0,494.0,659.0],0.76,"bell"))
	ambience = voice(-32,tone([47.0,62.0],3.0,"water"))
	pluck = voice(MUSIC_DB)
	reed = voice(MUSIC_DB)
	for stop: Array in TUNE:
		for note: int in stop:
			if note == 0 or notes.has(note):
				continue
			var hz := 440.0 * pow(2.0,(absi(note)-69)/12.0)
			if note > 0:
				notes[note] = tone([hz,hz*2.003,hz*3.01],0.43,"pluck")
			else:
				notes[note] = tone([hz,hz*3.0,hz*5.0],0.58,"reed")

func _start_water() -> void:
	fade_left = 0.0
	ambience.volume_db = -32.0
	if not ambience.playing:
		ambience.play()

func beat(slot: int, ticks: int) -> void:
	if not enabled:
		return
	var index := floori(float(ticks)/BEAT_TICKS)
	var key := slot*8+index
	if key == last_beat:
		return
	last_beat = key
	_start_water()
	var note: int = TUNE[slot][index]
	if not music_enabled or note == 0:
		return
	var instrument := reed if note < 0 else pluck
	instrument.stream = notes[note]
	instrument.play()

func _process(delta: float) -> void:
	if fade_left > 0:
		fade_left = maxf(0,fade_left-delta)
		ambience.volume_db = -32.0-48.0*(1.0-fade_left/0.08)
		if fade_left == 0:
			ambience.stop()
	if duck_left > 0:
		duck_left = maxf(0,duck_left-delta)
		_set_music_gain()

func _set_music_gain() -> void:
	var gain := MUSIC_DB-6.0*minf(1,duck_left/0.09)
	pluck.volume_db = gain
	reed.volume_db = gain

func sound(key: String) -> void:
	if not enabled:
		return
	_start_water()
	if key == "last":
		_stop_music()
	elif key in ["seal","catch","miss","timeout"]:
		duck_left = 0.24
		_set_music_gain()
	voices[key].play()

func set_enabled(on: bool) -> void:
	enabled = on
	if not enabled:
		silence()

func set_music(on: bool) -> void:
	music_enabled = on
	if not on:
		_stop_music()

func _stop_music() -> void:
	pluck.stop()
	reed.stop()
	duck_left = 0
	_set_music_gain()

func silence(fade: bool = false) -> void:
	for player: AudioStreamPlayer in voices.values():
		player.stop()
	_stop_music()
	last_beat = -1
	fade_left = 0.08 if fade and enabled and ambience.playing else 0.0
	if fade_left == 0:
		ambience.stop()

func tone(frequencies: Array, seconds: float, flavor: String) -> AudioStreamWAV:
	const RATE := 22050
	var stream := AudioStreamWAV.new()
	var samples := int(RATE * seconds)
	var buffer := PackedByteArray()
	buffer.resize(samples * 2)
	var seed := RandomNumberGenerator.new()
	seed.seed = 31107
	var smoothed := 0.0
	for index in range(samples):
		var time := index / float(RATE)
		var u := time / seconds
		var envelope := minf(1.0,u*90.0)*pow(1.0-u,2.6)
		var sum := 0.0
		for i in range(frequencies.size()):
			var pitch: float = frequencies[i]
			var glide := 0.5 if flavor == "drop" else 0.0
			sum += sin(TAU*pitch*time*(1.0-u*glide)) / (i+1.0)
		if flavor == "surf" or flavor == "water":
			smoothed = lerpf(smoothed,seed.randf_range(-1,1),0.13)
			sum = sum * 0.17 + smoothed * 1.65
			if flavor == "water":
				envelope = pow(sin(PI*u),2) * (0.6 + 0.4*sin(TAU*u))
		elif flavor == "reed":
			envelope = 0.62*pow(sin(PI*u),0.65)*(1.0+0.06*sin(TAU*time*5))
		elif flavor == "wood":
			sum += seed.randf_range(-0.35,0.35)*exp(-70*u)
			envelope = minf(1.0,u*180.0)*pow(1.0-u,4.0)
		buffer.encode_s16(index*2,roundi(clampf(sum*envelope*0.48,-1,1)*32767))
	stream.mix_rate = RATE
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.data = buffer
	if flavor == "water":
		stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
		stream.loop_end = samples
	return stream
