class_name Palette
extends RefCounted

const NAVY: Color = Color("#1B2B5A")
const SKY: Color = Color("#7CD3FF")
const SUN: Color = Color("#FFD23F")
const TOMATO: Color = Color("#FF5A4D")
const MINT: Color = Color("#5DE0B2")
const CREAM: Color = Color("#FFF6D6")
const WHITE: Color = Color("#FFFFFF")
const DEEP_MINT: Color = Color("#1E9B7A")
const STEEL: Color = Color("#3E5C92")

static func contrast(a: Color, b: Color) -> float:
	var first := _luminance(a)
	var second := _luminance(b)
	var brighter := maxf(first,second)
	var darker := minf(first,second)
	return (brighter + 0.05) / (darker + 0.05)

static func _luminance(color: Color) -> float:
	return 0.2126*_linear_component(color.r)+0.7152*_linear_component(color.g)+0.0722*_linear_component(color.b)

static func _linear_component(value: float) -> float:
	return value/12.92 if value <= 0.04045 else pow((value+0.055)/1.055,2.4)