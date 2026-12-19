extends SceneTree
const SJ := preload("res://save/save_json.gd")
const EN := preload("res://save/exact_num.gd")
func _init() -> void:
	var bytes: PackedByteArray = FileAccess.get_file_as_bytes("res://fix/nums.bin")
	var arr: Array = []
	var parsed_ok: int = 0
	var parsed: Array = SJ.parse(FileAccess.get_file_as_string("res://fix/nums-js.json"))["value"]
	for i: int in bytes.size() / 8:
		var exact: float = bytes.decode_double(i * 8)
		arr.append(exact)
		if float(parsed[i]) == exact:
			parsed_ok += 1
		elif i - parsed_ok < 4:
			print("  parse miss: exact ", SJ.number(exact), " got bits diff ", EN.bits_of(float(parsed[i])) - EN.bits_of(exact))
	var js: String = FileAccess.get_file_as_string("res://fix/nums-js.json")
	var jsitems: PackedStringArray = js.trim_prefix("[").trim_suffix("]").split(",")
	var wbad: int = 0
	for i: int in arr.size():
		if SJ.number(arr[i]) != jsitems[i]:
			wbad += 1
			if wbad < 4:
				print("  writer: ", SJ.number(arr[i]), " JS: ", jsitems[i])
	print("writer differs from JS on ", wbad, "/", arr.size())
	print("parser exact: ", parsed_ok, "/", arr.size())
	var s2f: int = 0
	var items: PackedStringArray = js.trim_prefix("[").trim_suffix("]").split(",")
	for i: int in items.size():
		if items[i].to_float() == float(arr[i]):
			s2f += 1
	print("String.to_float exact: ", s2f, "/", items.size())
	print("NUMS2 DONE")
	quit()
