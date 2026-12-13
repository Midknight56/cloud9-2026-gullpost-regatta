extends Node2D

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

func _ready() -> void:
	heavy = FontVariation.new()
	heavy.base_font = ThemeDB.fallback_font
	heavy.variation_embolden = 1.0
	heavy.spacing_glyph = 1

func surface(rect: Rect2, color: Color, border: Color = Color.TRANSPARENT, rounding: int = 16) -> void:
	var key := "%s:%s:%d" % [color.to_html(),border.to_html(),rounding]
	if not surfaces.has(key):
		var style := StyleBoxFlat.new()
		style.bg_color = color
		style.border_color = border
		style.set_border_width_all(1 if border.a > 0 else 0)
		style.set_corner_radius_all(rounding)
		style.anti_aliasing = true
		surfaces[key] = style
	draw_style_box(surfaces[key], rect)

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
	draw_polyline(PackedVector2Array([rect.position+Vector2(0,1),at+Vector2(0,1),Vector2(rect.end.x,rect.position.y+1)]),color,2.0,true)
