class_name AccountCtx
extends RefCounted
## What an account action may know of the world, handed in so that no action reads a clock, a page or a global
## random stream (CLAUDE.md: the same code must be able to run on a server later).
##   rng    the stream the action's rolls draw from (items, shard heroes, pages, a save's lineage id)
##   day    today as the JavaScript game writes it: local year-month-day without zero padding ("2026-1-5")
##   now_ms the time in milliseconds since 1970 (only the save store's stamp reads it)
##   stored whether a save was on the device when the account was loaded (arts.js artArsKeep: an old save keeps
##          the twelve arts it already had; a new player starts with none kept)

var rng: RngStream
var day: String = ""
var now_ms: float = 0.0
var stored: bool = false


func _init(stream: RngStream = null, today: String = "", now: float = 0.0, was_stored: bool = false) -> void:
	rng = stream if stream != null else RngStream.new(1)
	day = today
	now_ms = now
	stored = was_stored
