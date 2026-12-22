#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }

find_headless() {
  if [[ -n ${DOUYIN_PREVIEW_HEADLESS:-} ]]; then
    command -v "$DOUYIN_PREVIEW_HEADLESS"
    return
  fi
  if command -v chrome-headless-shell; then
    return
  fi
  local cache=$1 browser selected=
  for browser in "${PLAYWRIGHT_BROWSERS_PATH:-$cache/ms-playwright}"/chromium_headless_shell-*/*/chrome-headless-shell; do
    if [[ -x $browser ]]; then selected=$browser; fi
  done
  if [[ -n $selected ]]; then
    printf '%s\n' "$selected"
    return
  fi
  for browser in '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
    "$HOME/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" google-chrome chromium chromium-browser; do
    if command -v "$browser"; then return; fi
  done
  return 1
}

acquire_lock() {
  if command -v shlock >/dev/null; then
    local deadline=$((SECONDS + 150))
    until shlock -p "$$" -f "$state_dir/preview.pid"; do
      (( SECONDS < deadline )) || fail '等待其他预览操作结束超时。'
      sleep 0.1
    done
    pid_lock=$state_dir/preview.pid
  else
    command -v flock >/dev/null || fail '预览需要 shlock 或 flock 来串行启动。'
    exec 9> "$state_dir/preview.lock"
    flock -w 150 9 || fail '等待其他预览操作结束超时。'
  fi
}

release_lock() {
  if [[ -n $pid_lock ]]; then
    rm -f -- "$pid_lock"
    pid_lock=
  fi
  exec 9>&-
}

stop_child() {
  local pid=$1 attempt
  [[ -n $pid ]] || return 0
  if kill -TERM "$pid" 2>/dev/null; then
    for attempt in {1..20}; do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.05
    done
    kill -KILL "$pid" 2>/dev/null || true
  fi
  wait "$pid" 2>/dev/null || true
}

cleanup() {
  local status=$?
  stop_child "$cli_pid"
  release_lock
  if [[ -s $cli_log && ( $mode == selftest || $status != 0 ) ]]; then cat "$cli_log" >&2; fi
  rm -rf -- "$work"
}

wait_cli() {
  local status=0
  wait "$cli_pid" || status=$?
  cli_pid=
  return "$status"
}

wait_session() {
  local deadline=$((SECONDS + 120))
  while :; do
    preview_url=$(sed -n 's/^模拟器：\(https\{0,1\}:\/\/[^，]*\)，.*$/\1/p' "$cli_log")
    [[ -z $preview_url ]] || return 0
    if ! kill -0 "$cli_pid" 2>/dev/null; then
      wait_cli || return $?
      fail 'CLI 已退出，未返回预览会话地址。'
    fi
    (( SECONDS < deadline )) || fail '等待 CLI 预览会话超时。'
    sleep 0.1
  done
}

port_owners() {
  local listing status=0
  listing=$(lsof -nP -a -iTCP:"$debug_port" -sTCP:LISTEN -Fpn) || status=$?
  (( status <= 1 )) || fail "无法读取调试会话端口 $debug_port 的监听进程。"
  awk -v port="$debug_port" '
    /^p[0-9]+$/ { pid = substr($0, 2) }
    $0 == "n127.0.0.1:" port || $0 == "n*:" port || $0 == "n[::]:" port {
      if (pid > 1 && !seen[pid]++) print pid
    }
  ' <<< "$listing"
}

release_debug_port() {
  local original=$1 current pid attempt
  for pid in $original; do kill -TERM "$pid" 2>/dev/null || true; done
  for attempt in {1..20}; do
    current=$(port_owners)
    [[ -n $current ]] || return 0
    sleep 0.1
  done
  for pid in $current; do
    if [[ $'\n'$original$'\n' == *$'\n'$pid$'\n'* ]]; then
      kill -KILL "$pid" 2>/dev/null || true
    fi
  done
  for attempt in {1..20}; do
    [[ -n $(port_owners) ]] || return 0
    sleep 0.1
  done
  fail "无法释放调试会话端口 ${debug_port}。"
}

show_debug_tab() {
  osascript - "$1" "$2" "$3" <<'APPLESCRIPT'
on run arguments
	set pageURL to item 1 of arguments
	set marker to item 2 of arguments
	set lastID to item 3 of arguments
	set chromeWasRunning to application id "com.google.Chrome" is running
	tell application id "com.google.Chrome"
		if not chromeWasRunning then launch
		set backup to missing value
		repeat with browserWindow in windows
			repeat with tabIndex from 1 to count tabs of browserWindow
				set candidate to tab tabIndex of browserWindow
				set candidateURL to URL of candidate
				if candidateURL is not missing value and candidateURL contains marker then
					if (id of candidate as text) is lastID then return my showPage(browserWindow, tabIndex, pageURL)
					if backup is missing value then set backup to {contents of browserWindow, tabIndex as integer}
				end if
			end repeat
		end repeat
		if backup is not missing value then return my showPage(item 1 of backup, item 2 of backup, pageURL)
		if (count windows) is 0 then
			set browserWindow to make new window
			return my showPage(browserWindow, 1, pageURL)
		end if
		set browserWindow to front window
		if not chromeWasRunning and (count tabs of browserWindow) is 1 then
			if URL of first tab of browserWindow is in {missing value, "", "about:blank", "chrome://newtab/"} then return my showPage(browserWindow, 1, pageURL)
		end if
		make new tab at end of tabs of browserWindow
		return my showPage(browserWindow, (count tabs of browserWindow), pageURL)
	end tell
end run

on showPage(browserWindow, tabIndex, pageURL)
	tell application id "com.google.Chrome"
		set currentTab to tab tabIndex of browserWindow
		if URL of currentTab is pageURL then
			reload currentTab
		else
			set URL of currentTab to pageURL
		end if
		set active tab index of browserWindow to tabIndex
		set index of browserWindow to 1
		activate
		return id of currentTab as text
	end tell
end showPage
APPLESCRIPT
}

platform=$(uname -s)
cache=${XDG_CACHE_HOME:-$HOME/.cache}
if [[ $platform == Darwin ]]; then cache=${XDG_CACHE_HOME:-$HOME/Library/Caches}; fi
mode=${1:-}
case $mode in
  selftest|debug) shift ;;
  selftest-browser)
    headless=$(find_headless "$cache") || fail '找不到 Chrome 或 Chromium。'
    printf '%s\n' "$headless"
    exit 0 ;;
  *) fail '用法：bash web-preview.sh {selftest|debug} [目录或 ZIP] [--scene feed|detail] [--site URL] [--name 名称] [--actions 用例.json] [--dpr 1|2|both] [--evidence 截图目录] [--lane 泳道]' ;;
esac
target=.
if [[ $# -gt 0 && $1 != --* ]]; then target=$1; shift; fi
if [[ -d $target ]]; then
  target=$(cd -- "$target" && pwd -P)
elif [[ -f $target && $target == *.[zZ][iI][pP] ]]; then
  target=$(cd -- "$(dirname -- "$target")" && pwd -P)/$(basename -- "$target")
else
  fail "找不到可预览的目录或 ZIP：$target"
fi

site=${DOUYIN_INTERACT_BRIDGE_PREVIEW_SITE:-${DOUYIN_OPEN_INTERACT_PREVIEW_SITE:-${DOUYIN_OPEN_INTERACT_SIMULATOR_URL:-}}}
options=()
lane_args=()
while [[ $# -gt 0 ]]; do
  case $1 in
    --lane)
      [[ $# -ge 2 && $2 != --* ]] || fail "缺少 $1 的值。"
      lane_args=(--lane "$2")
      shift 2 ;;
    --scene|--site|--name|--actions|--dpr|--evidence)
      [[ $# -ge 2 && $2 != --* ]] || fail "缺少 $1 的值。"
      if [[ $1 == --actions || $1 == --dpr || $1 == --evidence ]]; then
        [[ $mode == selftest ]] || fail "$1 仅用于 selftest。"
      fi
      if [[ $1 == --site ]]; then site=$2; fi
      options+=("$1" "$2")
      shift 2 ;;
    *) fail "不支持的预览参数：$1" ;;
  esac
done

cli=${DOUYIN_PREVIEW_CLI:-douyin-interact-bridge-cli}
if ! cli=$(command -v "$cli"); then
  [[ -z ${DOUYIN_PREVIEW_CLI:-} && -x $HOME/.local/bin/douyin-interact-bridge-cli ]] || fail '找不到 douyin-interact-bridge-cli。请使用现有 CLI 安装入口。'
  cli=$HOME/.local/bin/douyin-interact-bridge-cli
fi
"$cli" ${lane_args[@]+"${lane_args[@]}"} auth status --require-access >&2
unset DOUYIN_INTERACT_BRIDGE_SIMULATOR DOUYIN_OPEN_INTERACT_SIMULATOR DOUYIN_INTERACT_BRIDGE_SIMULATOR_URL

state_dir=$cache/douyin-interact-bridge/web-preview
mkdir -p -- "$state_dir"
work=$(mktemp -d "${TMPDIR:-/tmp}/douyin-web-preview.XXXXXXXX")
cli_log=$work/cli.log
cli_pid= pid_lock=
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ $mode == selftest ]]; then
  headless=$(find_headless "$cache") || fail '找不到 Chrome 或 Chromium，无法运行无头自检。可用 DOUYIN_PREVIEW_HEADLESS 指定浏览器路径。'
  # selftest 使用随机端口 (--port 0) 与独立临时工作目录，不占用固定调试端口 18784，无需抢占全局 debug 锁
  "$cli" ${lane_args[@]+"${lane_args[@]}"} preview "$target" --json --no-open --port 0 --selftest-browser "$headless" ${options[@]+"${options[@]}"} 9>&- 2> "$cli_log" &
  cli_pid=$!
  wait_cli
  exit 0
fi

[[ $platform == Darwin ]] || fail '可见调试需要 macOS 和 Google Chrome。'
debug_port=18784
if [[ $site =~ ^https?://[^/]+:$debug_port([/?#]|$) ]]; then
  fail "静态站点和调试会话不能共用端口 ${debug_port}。"
fi
marker="cli=http%3A%2F%2F127.0.0.1%3A${debug_port}%2F__sim%2Fsession%2F"
acquire_lock
session_file=$state_dir/debug-session
key=$(printf '%q ' "$cli" "$target" "$site" ${lane_args[@]+"${lane_args[@]}"} ${options[@]+"${options[@]}"})
saved_key= saved_pid= saved_url= tab_id=
if [[ -f $session_file ]]; then
  { IFS= read -r saved_key; IFS= read -r saved_pid; IFS= read -r saved_url; IFS= read -r tab_id; } < "$session_file" || true
fi
owners=$(port_owners)
if [[ $saved_key == "$key" && -n $saved_pid && $saved_url == *"$marker"* && $'\n'$owners$'\n' == *$'\n'$saved_pid$'\n'* ]]; then
  tab_id=$(show_debug_tab "$saved_url" "$marker" "$tab_id")
  printf '%s\n' "$key" "$saved_pid" "$saved_url" "$tab_id" > "$session_file"
  printf '%s\n' '已刷新现有 Chrome 预览标签页。'
  exit 0
fi

release_debug_port "$owners"
"$cli" ${lane_args[@]+"${lane_args[@]}"} preview "$target" --no-open --port "$debug_port" ${options[@]+"${options[@]}"} 9>&- 2> "$cli_log" &
cli_pid=$!
wait_session
[[ $preview_url == *"$marker"* ]] || fail 'CLI 未返回固定端口的 Web 预览会话。'
tab_id=$(show_debug_tab "$preview_url" "$marker" "$tab_id")
printf '%s\n' "$key" "$cli_pid" "$preview_url" "$tab_id" > "$session_file"
release_lock
wait_cli
