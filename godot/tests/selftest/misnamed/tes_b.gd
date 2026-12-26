extends PortTest
## The file name lacks a letter (tes_ for test_): it would be skipped without a word.


func test_skipped() -> void:
	ok(false, "never runs")
