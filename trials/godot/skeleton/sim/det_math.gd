class_name DetMath
extends RefCounted
## Sine and cosine that give the SAME bits on every build (desktop, web, server).
##
## Why: Godot's sin()/cos()/atan2() call the platform's C maths library, and the Windows program and the web build
## round the last bit differently (measured 17 Dec 2026: FightCheck.math_fingerprint() differs for sin, cos and atan2,
## matches for sqrt, + - * / and fmod). One different bit in a spawn position changes the whole fight, so the fight
## (res://sim/) must use only DetMath for angles. sqrt() is safe (IEEE requires it to be exact).
## The drawing layer may use the built-in functions.
##
## Method: reduce the angle to [-pi/2, pi/2] with floor and the identity sin(pi - x) = sin(x), then a Taylor series
## to x^15 evaluated in a fixed order (only + - * /, which IEEE rounds the same everywhere). Error < 1e-11.

const _PI: float = 3.141592653589793
const _TAU: float = 6.283185307179586
const _HALF_PI: float = 1.5707963267948966


static func sin_d(x: float) -> float:
	# to [-pi, pi)
	var r: float = x - floorf((x + _PI) / _TAU) * _TAU
	# to [-pi/2, pi/2]
	if r > _HALF_PI:
		r = _PI - r
	elif r < -_HALF_PI:
		r = -_PI - r
	var r2: float = r * r
	# r - r^3/3! + r^5/5! - ... - r^15/15!, Horner form
	var p: float = -1.0 / 1307674368000.0
	p = p * r2 + 1.0 / 6227020800.0
	p = p * r2 - 1.0 / 39916800.0
	p = p * r2 + 1.0 / 362880.0
	p = p * r2 - 1.0 / 5040.0
	p = p * r2 + 1.0 / 120.0
	p = p * r2 - 1.0 / 6.0
	p = p * r2 + 1.0
	return r * p


static func cos_d(x: float) -> float:
	return sin_d(x + _HALF_PI)
