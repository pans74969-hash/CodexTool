extends RefCounted

# Whole game yuan. The archive's historical auction lots are never sale prices.
const SAVE:="user://counter_business_v1.dat"
const START:=600
const COSTS:=[
	240,480,80,980,180,1480,
	720,360,560,120,270,190,
	420,260,210,135,320,95,
	390,160,105,100,220,290,
	2200,125,90,170,155,850
]
var cash:=START
var sold:=0
var stock:=-1
var paid:=0
var last_profit:=0
var cuts:=PackedVector4Array()
var shallow:=false
var rim:=2.
var deviations:=PackedFloat32Array()
var polished:=false
var path:=SAVE

# Rows are matched pairs. The left lot is sealed, the right one is already open.
const ROWS:=[0,4,2, 3,1,5, 6,7,8, 9,10,11, 12,13,14, 15,16,17, 18,19,20, 21,22,23, 24,25,26, 27,28,29]
const ROCK_LABEL:=["小块","中块","大块"]
const GEM_LABEL:=["小颗","中等","大颗"]
const ROCK_SCALE:=[.73,.89,1.04]
const GEM_SCALE:=[.56,.76,.98]
const VALUE:=[.66,1.04,1.56]
var exposed:=false
var supply_seed:=randi_range(1,2147483646)
var legacy:=false

func roll(id:int,open:bool,channel:int) -> int:
	# Quoting, inspecting, paging and reloading use the same lot.
	return hash([supply_seed,sold,id,open,channel])%100

func rock_tier(id:int,open:bool) -> int:
	if legacy and id==stock:return 1
	if id==2 and open:return 0
	var row:=ROWS.find(id)
	return posmod(row+(2 if open else 1)+sold,3)

func gem_tier(id:int,open:bool) -> int:
	if legacy and id==stock:return 1
	if id==2 and open:return 0
	var size:=rock_tier(id,open)
	var draw:=roll(id,open,1)
	if open and sold==0 and id==0:return 2
	if size==0:return 0 if draw<72 else 1
	if size==1:return 0 if draw<22 else 1 if draw<82 else 2
	return 0 if draw<10 else 1 if draw<40 else 2

func rock_scale(id:int,open:bool) -> float:
	return 1. if legacy and id==stock else ROCK_SCALE[rock_tier(id,open)]

func gem_scale(id:int,open:bool) -> float:
	return 1. if legacy and id==stock else GEM_SCALE[gem_tier(id,open)]

func cost(id:int,open:=false) -> int:
	if legacy and id==stock:return COSTS[id]
	if id==2 and open:return 80
	var factor:float=VALUE[gem_tier(id,true)]*1.11 if open else [.67,.96,1.24][rock_tier(id,false)]
	return maxi(80,roundi(COSTS[id]*factor))

func quote(id:int,open:bool,tier:int,perfect:bool) -> int:
	if legacy and id==stock:
		if id==2:return 100 if perfect else 84
		if not perfect:return maxi(80,roundi(paid*(.78 if paid<300 else .56)))
		return roundi(paid*(1.+(.36 if paid<300 else .52)+(.14 if (id+sold)%5==0 else 0.)))
	if id==2 and open:return 100 if perfect else 84
	var value:float=maxf(80.,COSTS[id]*VALUE[tier])
	var high:=1.36+(.12 if (id+sold)%5==0 else 0.)
	return maxi(80,roundi(value*(high if perfect else .82)))

# Never price a closed lot from its hidden result in the buying UI.
func range_price(id:int,open:bool,high:bool) -> int:
	var top:=1 if rock_tier(id,false)==0 else 2
	var tier:=gem_tier(id,true) if open else (top if high else 0)
	return quote(id,open,tier,high)

func offer(completed:int) -> int:
	if stock<0:return 0
	var points:=0.
	for i in mini(completed,deviations.size()):
		var miss:=deviations[i]
		# Under-grinding leaves a dull patch. Over-grinding also loses weight.
		points+=1. if miss==0. else maxf(0.,(.48 if miss<0. else .32)-.48*absf(miss))
	var tier:=gem_tier(stock,exposed)
	var base:=quote(stock,exposed,tier,false)
	return base+roundi((quote(stock,exposed,tier,true)-base)*points/4.)

func buy(id:int,open:=false) -> bool:
	if stock>=0 or id<0 or id>=COSTS.size() or cost(id,open)>cash:return false
	stock=id
	exposed=open
	paid=cost(id,open)
	cash-=paid
	if store():return true
	cash+=paid
	paid=0
	exposed=false
	stock=-1
	return false

func checkpoint(piece,done:bool) -> bool:
	if stock!=piece.kind or deviations.size()>4 or (done and deviations.size()!=4):return false
	polished=done
	cuts=piece.cuts.duplicate()
	rim=piece.rim
	shallow=piece.shallow
	return store()

func sell() -> bool:
	if not polished or stock<0 or cuts.is_empty() or deviations.size()!=4:return false
	var receipt:=offer(4)
	var previous:=snapshot()
	last_profit=receipt-paid
	cash+=receipt
	sold+=1
	exposed=false
	legacy=false
	stock=-1
	paid=0
	cuts=PackedVector4Array()
	deviations=PackedFloat32Array()
	shallow=false
	polished=false
	rim=2.
	if store():return true
	unpack(previous)
	return false

func snapshot() -> Array:
	return [cash,sold,stock,paid,last_profit,cuts,shallow,rim,deviations,polished,exposed,supply_seed,legacy]

func unpack(data:Array) -> void:
	cash=data[0]
	sold=data[1]
	stock=data[2]
	paid=data[3]
	last_profit=data[4]
	cuts=data[5]
	shallow=data[6]
	rim=data[7]
	deviations=data[8]
	polished=data[9]
	exposed=data[10]
	supply_seed=data[11]
	legacy=data[12]

func store() -> bool:
	if path.is_empty():return true
	var tmp:=path+".new"
	var file:=FileAccess.open(tmp,FileAccess.WRITE)
	if file==null:return false
	file.store_var(snapshot())
	file.flush()
	var ok:=file.get_error()==OK
	file.close()
	return ok and DirAccess.rename_absolute(tmp,path)==OK

func restore() -> bool:
	if path.is_empty():return true
	if not FileAccess.file_exists(path):return store()
	var file:=FileAccess.open(path,FileAccess.READ)
	if not file:return false
	var data:Variant=file.get_var(false)
	if not data is Array or data.size() not in [10,13]:return false
	for i in 5:
		if not data[i] is int:return false
	if data[0]<0 or data[1]<0 or data[2]< -1 or data[2]>=COSTS.size():return false
	if data.size()==10:
		# Preserve an existing purchase and its original offer. An older
		# balance also sees stable stock before the next save is written.
		data.append_array([false,hash(data.slice(0,5)),data[2]>=0])
	if not data[10] is bool or not data[11] is int or not data[12] is bool:return false
	if not data[5] is PackedVector4Array or not data[6] is bool or not data[7] is float or not data[8] is PackedFloat32Array:return false
	if data[5].size() not in [0,96] or data[8].size()>4 or not data[9] is bool:return false
	if data[5].is_empty() and not data[8].is_empty():return false
	if data[9] and data[8].size()!=4:return false
	if not is_finite(data[7]):return false
	if data[2]<0 and not data[5].is_empty():return false
	for v in data[5]:
		if not v.is_finite():return false
	for e in data[8]:
		if not is_finite(e) or absf(e)>1.:return false
	unpack(data)
	if paid!=(0 if stock<0 else cost(stock,exposed)):return false
	return true
