extends RefCounted

# Each value is the price of a specific Heritage Auctions lot in US cents.
# Mineral catalog order is also the saved-game ID. See 拍卖记录.md for sources.
const USD_CENTS:=[
	350000, # 红宝石 · 172540-71095
	68750, # 祖母绿 · 172608-74066
	27500, # 紫水晶 · 212627-76043
	475000, # 钻石 · 5557-55312
	200000, # 海蓝宝 · 172606-72078
	2250000, # 亚历山大变石 · 5579-55061
	20000000, # 蓝宝石 · 5541-55112
	687500, # 尖晶石 · 5585-55135
	312500, # 坦桑石 · 5579-55056
	32500, # 橄榄石 · 212605-80033
	275000, # 锰铝榴石 · 172610-72057
	575000, # 金色托帕石 · 8219-72184
	62500, # 西瓜碧玺 · 172547-74097
	40000, # 摩根石 · 212511-77027
	162500, # 紫锂辉石 · 172544-71119
	125000, # 锆石 · 172644-71108
	143750, # 堇青石 · 8248-72039
	32500, # 萤石 · 172431-72144
	87500, # 火欧泊 · 172533-73055
	15000, # 月光石 · 212606-76004
	20900, # 拉长石 · 212612-78028
	26250, # 孔雀石 · 212609-79041
	55000, # 绿松石 · 212604-79054
	62500, # 青金石 · 172639-75094
	181250, # 翡翠 · 172607-73045
	10400, # 缠丝玛瑙 · 212628-77047
	33750, # 虎眼石 · 212552-79040
	45000, # 菱锰矿 · 212635-79039
	40000, # 日光石 · 211805-76040
	50000, # 金绿猫眼 · 171625-73042
]

# 2026-12-24 central parity. Keep all calculations in fen until display.
const CNY_PER_USD:=6.7040
const UNITS:=[[100000000,"亿"],[10000000,"千万"],[1000000,"百万"],[10000,"万"]]

static func full_fen(kind:int) -> int:
	return roundi(USD_CENTS[kind]*CNY_PER_USD)

static func value(kind:int,completed:int,total:int) -> int:
	return roundi(float(full_fen(kind))*clampi(completed,0,total)/total)

static func money(fen:int) -> String:
	var yuan:=roundi(fen/100.)
	for pair in UNITS:
		var unit:int=pair[0]
		if yuan>=unit:
			var digits:=str(roundi(float(fen)/unit))
			var whole:=digits.left(-2)
			var decimals:=digits.right(2).trim_suffix("0").trim_suffix("0")
			return "¥"+whole+("."+decimals if not decimals.is_empty() else "")+pair[1]
	var digits:=str(yuan)
	if yuan>=1000: digits=digits.insert(digits.length()-3,",")
	return "¥"+digits
