extends SceneTree

func _initialize() -> void:
	var output := FileAccess.open("res://booth/GODOT-NOTICES.txt",FileAccess.WRITE)
	if output == null:
		printerr("Unable to write Godot notices.")
		quit(1)
		return
	output.store_line("Godot " + str(Engine.get_version_info().string))
	output.store_line(Engine.get_license_text())
	output.store_line("Bundled components reported by this Godot version")
	for component: Dictionary in Engine.get_copyright_info():
		output.store_line("\n" + component["name"])
		for part: Dictionary in component["parts"]:
			output.store_line("License: " + part["license"])
			for notice: String in part["copyright"]:
				output.store_line(notice)
			for file: String in part["files"]:
				output.store_line("  " + file)
	output.store_line("\nComponent license texts")
	var licenses := Engine.get_license_info()
	for key: String in licenses:
		output.store_line("\n" + key + "\n" + String(licenses[key]).strip_edges(false,true))
	output.close()
	quit()
