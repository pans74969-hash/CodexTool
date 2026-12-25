extends RefCounted

# Tuning for one ordinary ruby. Weight is in hundredths of a rough carat.
# These are sandbox quotes only. No auction data or wallet is involved.
const START:=70
const GAIN:=3
const MAX_DOSES:=30
const YIELD_PERCENT:=40
const YUAN_PER_CUT_CT:=2500

var day:=1
var doses:=0

func available() -> bool:
	return doses<day and doses<MAX_DOSES

func consume() -> bool:
	if not available():return false
	doses+=1
	return true

func next_day() -> void:
	if not available() and doses<MAX_DOSES:day+=1

static func weight(n:int) -> int:
	return START+clampi(n,0,MAX_DOSES)*GAIN

static func quote(n:int) -> int:
	# A larger stone has exactly the same grade. Round only the total.
	return roundi(weight(n)*YIELD_PERCENT*YUAN_PER_CUT_CT/10000.)
