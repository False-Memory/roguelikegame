extends PortTest


func test_user_folder_settings() -> void:
	eq(ProjectSettings.get_setting("application/config/use_custom_user_dir"), true, "use_custom_user_dir")
	eq(ProjectSettings.get_setting("application/config/custom_user_dir_name"), "SwornToTheEnd", "custom_user_dir_name")
	eq(ProjectSettings.get_setting("application/config/name"), "Sworn to the End", "project name")


func test_file_logging_off() -> void:
	eq(ProjectSettings.get_setting("debug/file_logging/enable_file_logging"), false, "file logging off")
	eq(ProjectSettings.get_setting("debug/file_logging/enable_file_logging.pc"), false, "file logging off (pc)")
