class_name WebFiles
extends RefCounted
## Save files in a web build, where the game cannot reach the player's folders: an export is handed to the browser
## as a download, and a file to load is chosen with the browser's own file picker and read by the page, whose
## answer comes back through a JavaScriptBridge callback. Only used when OS.has_feature("web").

## The page calls this with (text, error) once the chosen file is read. Kept here so it is not freed while the
## picker is open.
static var _callback: JavaScriptObject = null
static var _lobby: Lobby = null


static func available() -> bool:
	return OS.has_feature("web")


## Offers text to the browser as a file download named name.
static func download(text: String, name: String) -> void:
	if available():
		JavaScriptBridge.download_buffer(text.to_utf8_buffer(), name, "application/json")


## Opens the browser's file picker; the chosen file's text goes to LobbySaves.import_text, or a refusal when it is
## too large or cannot be read.
static func pick(l: Lobby) -> void:
	if not available():
		return
	_lobby = l
	if _callback == null:
		_callback = JavaScriptBridge.create_callback(_picked)
		var win: JavaScriptObject = JavaScriptBridge.get_interface("window")
		win.set("swornSaveFilePicked", _callback)
	var code: String = ("(function(){var i=document.createElement('input');i.type='file';i.accept='.json,.txt,application/json,text/plain';"
			+ "i.onchange=function(){var f=i.files&&i.files[0];if(!f)return;"
			+ "if(f.size>%d){window.swornSaveFilePicked('','The file is too large to be a save file.');return}"
			+ "f.text().then(function(t){window.swornSaveFilePicked(t,'')},function(){window.swornSaveFilePicked('','The file could not be read.')})};"
			+ "i.click()})()") % SaveImport.MAX_BYTES
	JavaScriptBridge.eval(code, true)


static func _picked(args: Array) -> void:
	var l: Lobby = _lobby
	if l == null or not is_instance_valid(l):
		return
	var text: String = str(args[0]) if args.size() > 0 else ""
	var err: String = str(args[1]) if args.size() > 1 else ""
	if err != "":
		LobbySaves.refuse(l, err)
		return
	LobbySaves.import_text(l, text, "This file")
