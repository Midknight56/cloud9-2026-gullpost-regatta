extends "res://art/StageInk.gd"

const INK: Color = Palette.NAVY
const DEEP: Color = Palette.STEEL
const PAPER: Color = Palette.CREAM
const LIGHT: Color = Palette.SKY
const TEAL: Color = Palette.MINT
const GOLD: Color = Palette.SUN
const RED: Color = Palette.TOMATO
const CORAL: Color = Palette.TOMATO

var heavy: Font
var surfaces: Dictionary = {}

func postmark(seconds: float, fold: float, since_contact: float, animated: bool) -> void:
	const VERMILION: Color = Palette.TOMATO
	var hub := Vector2(848,100)
	ink_disc(hub,81,INK)
	ink_disc(hub,78,PAPER)
	ink_disc(hub,73,VERMILION,false,3.2)
	for cut in range(8):
		var angle := float(cut)*TAU/8.0
		ink_arc(hub,66,angle+0.035,angle+TAU/8.0-0.035,11,VERMILION,3.7)
	var stand := StageInk.harbor_gull()
	if stand:
		draw_texture_rect(stand,Rect2(hub-Vector2(66.2,65.3),Vector2(132.4,130.6)),false)
	else:
		mail_gull(hub+Vector2(1,6),3.84,true,fold,seconds)
	if since_contact >= 0.0:
		var reveal := minf(1.0,since_contact/0.18) if animated else 1.0
		for row in range(3):
			var wave := PackedVector2Array()
			for step in range(1+ceili(36*reveal)):
				wave.append(Vector2(697+step*3,134+row*9+sin(step*0.32)*3))
			ink_path(wave,VERMILION,3.2)

func _ready() -> void:
	heavy = StageInk.text_font(700)

func surface(rect: Rect2, color: Color = Palette.WHITE, border: Variant = 8, radius: int = 28, shadow: int = 10) -> void:
	var border_color: Color = Palette.NAVY
	var border_width := 8
	if typeof(border) == TYPE_COLOR:
		var legacy_border: Color = border
		if legacy_border.a > 0.0:
			border_color = legacy_border
	else:
		border_width = maxi(0,int(border))
	radius = maxi(0,radius)
	shadow = maxi(0,shadow)
	var key := "%s:%s:%d:%d" % [color.to_html(true),border_color.to_html(true),border_width,radius]
	if not surfaces.has(key):
		surfaces[key] = _panel_texture(color,border_color,border_width,radius)
	if shadow > 0:
		var shadow_key := "shadow:%d" % radius
		if not surfaces.has(shadow_key):
			surfaces[shadow_key] = _panel_texture(Palette.NAVY,Palette.NAVY,0,radius)
		draw_style_box(surfaces[shadow_key],Rect2(rect.position+Vector2(0,shadow),rect.size))
	draw_style_box(surfaces[key],rect)

func _panel_texture(fill: Color, border: Color, border_width: int, radius: int) -> StyleBoxTexture:
	# Matching nine-slice textures keep rounded HUD panels in the pooled canvas path.
	var margin := maxi(1,radius)
	var inner_radius := maxi(0,radius-border_width)
	var extent := margin * 2 + 1
	var image := Image.create_empty(extent,extent,false,Image.FORMAT_RGBA8)
	for y in range(extent):
		for x in range(extent):
			var point := Vector2(x-margin,y-margin)
			var outer_distance := _rounded_distance(point,Vector2.ONE*radius,radius)
			var inner_distance := _rounded_distance(point,Vector2.ONE*inner_radius,inner_radius)
			var pixel := border.lerp(fill,clampf(0.5-inner_distance,0,1))
			pixel.a *= clampf(0.5-outer_distance,0,1)
			image.set_pixel(x,y,pixel)
	var style := StyleBoxTexture.new()
	style.texture = ImageTexture.create_from_image(image)
	for side in [SIDE_LEFT,SIDE_TOP,SIDE_RIGHT,SIDE_BOTTOM]:
		style.set_texture_margin(side,margin)
	return style

func _rounded_distance(point: Vector2, half_size: Vector2, corner_radius: float) -> float:
	var q := point.abs()-half_size+Vector2.ONE*corner_radius
	return q.max(Vector2.ZERO).length()+minf(maxf(q.x,q.y),0.0)-corner_radius

func say(value: String, x: float, baseline: float, size: int, color: Color = INK, strong: bool = false, display: bool = false) -> void:
	var font: Font = StageInk.display_font() if display else (heavy if strong else StageInk.text_font(600))
	draw_string(font, Vector2(x, baseline), value, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)

func centered(value: String, center: float, baseline: float, size: int, color: Color = INK, strong: bool = false, display: bool = false) -> void:
	var font: Font = StageInk.display_font() if display else (heavy if strong else StageInk.text_font(600))
	var extent := font.get_string_size(value, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	say(value, center - extent / 2.0, baseline, size, color, strong, display)

func rule(a: Vector2, b: Vector2, color: Color = LIGHT, weight: float = 1.0) -> void:
	draw_line(a, b, color, weight, true)

func label(value: String, x: float, baseline: float, color: Color = INK) -> void:
	say(value, x, baseline, 15, color, true)

func envelope(at: Vector2, size: float, color: Color) -> void:
	var rect := Rect2(at - Vector2(size, size * 0.67) * 0.5, Vector2(size, size * 0.67))
	draw_rect(rect, color, false, 2.0)
	ink_path(PackedVector2Array([rect.position+Vector2(0,1),at+Vector2(0,1),Vector2(rect.end.x,rect.position.y+1)]),color,2.0,true)

# The first two rows carry individual marks. The last row holds ten separate
# outlined glyphs with their own advances so totals can use the live score.
enum Mark { BURST, HAND, CLOUD, SMALL_STAR, CHECK, STAR, MINT_STAR, PLANE, GLINT, SPARK, NUMBER, SEALED, CAUGHT, NEXT, WAITING }
const DIGIT_WIDTHS := [85.64,54.41,70.36,70.77,80.14,70.22,77.06,67.0,76.39,75.72]

func mark(index: int, at: Vector2, ratio: float = 1.0) -> void:
	var marks := postal_marks()
	if marks:
		var source := Rect2((index % 8)*200,floori(index/8.0)*200,200,200)
		var span := Vector2.ONE*(200.0/1.5)*ratio
		draw_texture_rect_region(marks,Rect2(at-span/2,span),source)

func postage(total: int, at: Vector2, ratio: float = 1.0) -> void:
	var marks := postal_marks()
	if not marks:
		say(str(total),at.x,at.y+72,84,INK,true,true)
		return
	var factor := ratio/1.5
	for character in str(total):
		var digit := int(character)
		var source := Rect2(digit*150,400,150,200)
		draw_texture_rect_region(marks,Rect2(at-Vector2(20,20)*factor,source.size*factor),source)
		at.x += DIGIT_WIDTHS[digit]*factor

func tracked(value: String, at: Vector2, size: int, tracking: float, tint: Color) -> void:
	for letter in value:
		say(letter,at.x,at.y,size,tint,true)
		at.x += heavy.get_string_size(letter,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x+tracking

func sticker(rect: Rect2, radius: int = 29, depth: int = 8) -> void:
	var key := "shade:%d" % radius
	if not surfaces.has(key):
		var shade := StyleBoxFlat.new()
		shade.bg_color = INK
		shade.set_corner_radius_all(radius)
		shade.shadow_size = 17
		shade.shadow_offset = Vector2(0,11)
		shade.shadow_color = Color(INK,0.28)
		surfaces[key] = shade
	draw_style_box(surfaces[key],rect)
	surface(rect,Color.WHITE,5,radius,depth)

func route_icon(index: int, at: Vector2, span: float, tint: Color) -> void:
	if landmarks():
		landmark(index,Rect2(at-Vector2.ONE*span/2,Vector2.ONE*span),tint)
	else:
		centered(str(index+1),at.x,at.y+8,23,tint,true,true)
