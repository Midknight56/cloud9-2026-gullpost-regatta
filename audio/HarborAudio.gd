extends Node

var cues: Dictionary = {}
var player: AudioStreamPlayer
var ambience: AudioStreamPlayer
var enabled := true

func _ready() -> void:
	player = AudioStreamPlayer.new()
	ambience = AudioStreamPlayer.new()
	player.max_polyphony = 2
	player.volume_db = -12.0
	ambience.volume_db = -32.0
	add_child(player)
	add_child(ambience)
	cues["bell"] = tone([518.0, 780.0, 1047.0],0.60,"bell")
	cues["drop"] = tone([385.0, 580.0],0.14,"drop")
	cues["seal"] = tone([659.0, 988.0, 1318.0],0.35,"bell")
	cues["catch"] = tone([440.0, 660.0],0.29,"bell")
	cues["miss"] = tone([46.0, 86.0],0.42,"surf")
	cues["last"] = tone([330.0, 494.0, 659.0],0.76,"bell")
	cues["water"] = tone([47.0, 62.0],3.0,"water")

func sound(key: String) -> void:
	if not enabled:
		return
	if not ambience.playing:
		ambience.stream = cues["water"]
		ambience.play()
	player.stream = cues[key]
	player.play()

func set_enabled(on: bool) -> void:
	enabled = on
	if not enabled:
		silence()

func silence() -> void:
	player.stop()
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
		buffer.encode_s16(index*2,roundi(clampf(sum*envelope*0.48,-1,1)*32767))
	stream.mix_rate = RATE
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.data = buffer
	if flavor == "water":
		stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
		stream.loop_end = samples
	return stream
