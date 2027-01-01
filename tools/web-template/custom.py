# Stripped SCons build profile for Sworn to the End's Godot 4.8 Web export template.
# Every disabled module below was audited against all live GDScript/scene/resource files (0 references).
# Keeps: GDScript, 3D GL Compatibility (WebGL2), GLTF (with WebP/JPEG/PNG), FreeType + text_server_adv (exact CJK
# line wrapping), WebSocket + mbedTLS (online co-op & cloud sync), RegEx (save import), MP3 + WAV/QOA audio, 2D UI.
# Keeps threads=no so no COOP/COEP headers are needed (preserving Clerk sign-in per docs/godot/web-host.md).

target = "template_release"
platform = "web"
threads = "no"
optimize = "size"
lto = "full"
debug_symbols = "no"
production = "yes"

# Unused core engines (the fight runs its own deterministic simulation in GDScript)
disable_physics_2d = "yes"
disable_physics_3d = "yes"
disable_navigation_2d = "yes"
disable_navigation_3d = "yes"
disable_xr = "yes"

# Unused physics / navigation / XR modules
module_godot_physics_2d_enabled = "no"
module_godot_physics_3d_enabled = "no"
module_jolt_physics_enabled = "no"
module_navigation_2d_enabled = "no"
module_navigation_3d_enabled = "no"
module_openxr_enabled = "no"
module_mobile_vr_enabled = "no"
module_webxr_enabled = "no"

# Unused networking / multiplayer modules (game uses WebSocketPeer + HTTPRequest only)
module_webrtc_enabled = "no"
module_enet_enabled = "no"
module_multiplayer_enabled = "no"
module_upnp_enabled = "no"
module_jsonrpc_enabled = "no"

# Unused 3D geometry / baking / lighting modules
module_csg_enabled = "no"
module_gridmap_enabled = "no"
module_vhacd_enabled = "no"
module_meshoptimizer_enabled = "no"
module_xatlas_unwrap_enabled = "no"
module_lightmapper_rd_enabled = "no"
module_raycast_enabled = "no"

# Unused audio / video modules (music is MP3; SFX are QOA inside AudioStreamWAV)
module_theora_enabled = "no"
module_interactive_music_enabled = "no"
module_vorbis_enabled = "no"
module_ogg_enabled = "no"

# Unused image / font / misc modules (fonts have MSDF disabled; models use WebP/JPEG/PNG;
# SVG stays enabled because Godot's default theme rasterizes CheckButton and HSlider icons via SVG)
module_hdr_enabled = "no"
module_tinyexr_enabled = "no"
module_tga_enabled = "no"
module_bmp_enabled = "no"
module_dds_enabled = "no"
module_fbx_enabled = "no"
module_noise_enabled = "no"
module_zip_enabled = "no"
module_camera_enabled = "no"
module_msdfgen_enabled = "no"
module_ktx_enabled = "no"
module_basis_universal_enabled = "no"
