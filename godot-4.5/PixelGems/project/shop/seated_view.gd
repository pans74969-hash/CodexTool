extends RefCounted

# Centimetres. The desk is Y=0, +Z points into the room. The origin is
# directly below the seated player's eyes when the head is upright.
const STATURE := 172.0
const SEAT := 45.0
const DESK := 75.0
const SEATED_EYE_RATIO := 0.46 # proportion chosen for this character
const NECK_TO_EYE := Vector3(0,10,9)
# Distances from the near edge, independent of the head and lens.
const NEAR_EDGE := -7.0
const DESK_DEPTH := 80.0
const WORK_DEPTH := 42.0
const BACK := Vector3(0,0,NEAR_EDGE+DESK_DEPTH)
# The picker sits at Y=0. The transaction surface and its contents
# use this same reference plane and the original seated eye path.
const TRADE_RISE := 17.0
const TRADE_FRONT := NEAR_EDGE+WORK_DEPTH
const TRADE_BACK := BACK+Vector3.UP*TRADE_RISE
const TRADE_BASE := Vector3(0,0,TRADE_FRONT)
const TRADE_LIP := TRADE_BASE+Vector3.UP*TRADE_RISE
const ROOM_CORNER := Vector3(92,-DESK,360)
const HEAD_BOW := deg_to_rad(42.)
const NEAR_GAZE := deg_to_rad(75.)
const CONVERSATION_GAZE := deg_to_rad(12.)
const FOV := deg_to_rad(59.)
const CENTER := Vector2(108,160)

var upright_height := SEAT+STATURE*SEATED_EYE_RATIO-DESK
var upright_neck := Vector3.UP*upright_height-NECK_TO_EYE
var neck := upright_neck
# Forward lean of the seated shopkeeper, in addition to the head rotation.
const LEAN := Vector3(0,-6.,1.)
var at_counter:bool
var focal := CENTER.y/tan(FOV*.5)
var eye:Vector3
var forward:Vector3
var down:Vector3
var initial_focal:float
var initial_eye:Vector3
var initial_forward:Vector3
var initial_down:Vector3

func _init(counter:=false) -> void:
	at_counter=counter
	tilt(0.)
	initial_focal=focal
	initial_eye=eye
	initial_forward=forward
	initial_down=down

func tilt(t:float) -> void:
	# Straighten the torso as the gaze comes off the working surface.
	neck=upright_neck+LEAN*(1.-smoothstep(0.,.74,t)) if at_counter else upright_neck
	focal=CENTER.y/tan(FOV*.5)
	eye=neck+NECK_TO_EYE.rotated(Vector3.RIGHT,HEAD_BOW*(1.-t))
	# Upright head, gaze slightly down. Neither endpoint depends on the counter.
	var pitch:=lerpf(NEAR_GAZE,CONVERSATION_GAZE,t)
	forward=Vector3(0,-sin(pitch),cos(pitch))
	down=Vector3(0,-cos(pitch),-sin(pitch))

# Stand back from the near edge while lowering the gaze. Leave the ore
# anchors in centimetres; the same projection drives the rim and shadows.
func step_back(u:float) -> void:
	eye+=Vector3(4.*sin(u*PI),14.*u,-55.*u)
	var pitch:=lerpf(atan2(-forward.y,forward.z),deg_to_rad(87.),u)
	forward=Vector3(0,-sin(pitch),cos(pitch))
	down=Vector3(0,-cos(pitch),-sin(pitch))

# Approach the specimen along the viewing ray. Keep a working distance
# of 15 cm, then use the same optical magnification for the entire room.
func inspect(target:Vector3,u:float) -> void:
	eye=eye.lerp(target-forward*15.,u)
	focal*=1.+.5*u*u

func project(world:Vector3) -> Vector2:
	var v:=world-eye
	var depth:=v.dot(forward)
	return CENTER+Vector2(v.x,v.dot(down))*(focal/maxf(depth,.01))

# An original picker pixel defines a ray. Intersect it with the desk or
# with a plane at the given height above it, always in the initial pose.
func unproject(pixel:Vector2,height:=0.) -> Vector3:
	var offset:=(pixel-CENTER)/initial_focal
	var ray:=initial_forward+offset.y*initial_down+offset.x*Vector3.RIGHT
	return initial_eye+ray*((height-initial_eye.y)/ray.y)

func on_desk(pixel:Vector2) -> Vector2:
	return project(unproject(pixel))
