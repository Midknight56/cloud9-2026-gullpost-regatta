extends "res://art/StageInk.gd"

const INK = Color("#162f44")
const DEEP = Color("#102638")
const PAPER = Color("#fff4d4")
const LIGHT = Color("#93bcb5")
const TEAL = Color("#bbe7d2")
const GOLD = Color("#f5c072")
const RED = Color("#f4a485")
const CORAL = Color("#ffbe9c")

var heavy: FontVariation
var surfaces: Dictionary = {}

func postmark(seconds: float, fold: float, since_contact: float, animated: bool) -> void:
	const VERMILION := Color("#bb4432")
	var hub := Vector2(848,100)
	ink_disc(hub,81,INK)
	ink_disc(hub,78,PAPER)
	ink_disc(hub,73,VERMILION,false,3.2)
	for cut in range(8):
		var angle := float(cut)*TAU/8.0
		ink_arc(hub,66,angle+0.035,angle+TAU/8.0-0.035,11,VERMILION,3.7)
	mail_gull(hub+Vector2(1,6),3.84,true,fold,seconds)
	if since_contact >= 0.0:
		var reveal := minf(1.0,since_contact/0.18) if animated else 1.0
		for row in range(3):
			var wave := PackedVector2Array()
			for step in range(1+ceili(36*reveal)):
				wave.append(Vector2(697+step*3,134+row*9+sin(step*0.32)*3))
			ink_path(wave,VERMILION,3.2)

func _ready() -> void:
	heavy = FontVariation.new()
	heavy.base_font = ThemeDB.fallback_font
	heavy.variation_embolden = 1.0
	heavy.spacing_glyph = 1

func surface(rect: Rect2, color: Color, border: Color = Color.TRANSPARENT, rounding: int = 16) -> void:
	var key := "%s:%s:%d" % [color.to_html(),border.to_html(),rounding]
	if not surfaces.has(key):
		surfaces[key] = _panel_texture(color,border,rounding)
	draw_style_box(surfaces[key], rect)

func _panel_texture(fill: Color, border: Color, radius: int) -> StyleBoxTexture:
	# Matching nine-slice textures keep rounded HUD panels in the pooled canvas path.
	var margin := radius + 2
	var extent := margin * 2 + 1
	var image := Image.create_empty(extent,extent,false,Image.FORMAT_RGBA8)
	for y in range(extent):
		for x in range(extent):
			var point := Vector2(x-margin,y-margin).abs() - Vector2.ONE*(margin-radius)
			var distance := point.max(Vector2.ZERO).length() + minf(maxf(point.x,point.y),0) - radius
			var pixel := border.lerp(fill,clampf(-distance-0.2,0,1)) if border.a > 0 else fill
			pixel.a *= clampf(0.5-distance,0,1)
			image.set_pixel(x,y,pixel)
	var style := StyleBoxTexture.new()
	style.texture = ImageTexture.create_from_image(image)
	for side in [SIDE_LEFT,SIDE_TOP,SIDE_RIGHT,SIDE_BOTTOM]:
		style.set_texture_margin(side,margin)
	return style

func say(value: String, x: float, baseline: float, size: int, color: Color = PAPER, strong: bool = false) -> void:
	draw_string(heavy if strong else ThemeDB.fallback_font, Vector2(x, baseline), value, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)

func centered(value: String, center: float, baseline: float, size: int, color: Color = PAPER, strong: bool = false) -> void:
	var font: Font = heavy if strong else ThemeDB.fallback_font
	var extent := font.get_string_size(value, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	say(value, center - extent / 2.0, baseline, size, color, strong)

func rule(a: Vector2, b: Vector2, color: Color = LIGHT, weight: float = 1.0) -> void:
	draw_line(a, b, color, weight, true)

func label(value: String, x: float, baseline: float, color: Color = TEAL) -> void:
	say(value, x, baseline, 15, color, true)

func envelope(at: Vector2, size: float, color: Color) -> void:
	var rect := Rect2(at - Vector2(size, size * 0.67) * 0.5, Vector2(size, size * 0.67))
	draw_rect(rect, color, false, 2.0)
	ink_path(PackedVector2Array([rect.position+Vector2(0,1),at+Vector2(0,1),Vector2(rect.end.x,rect.position.y+1)]),color,2.0,true)
