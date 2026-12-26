extends PortTest
## No method name starts with test_ on purpose: a suite that runs nothing must not pass.


func tst_misspelled() -> void:
	ok(true, "never runs")
