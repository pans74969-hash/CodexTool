#!/usr/bin/env python3
"""Inspect identifiable Canvas 2D calls in candidate sources and ZIPs.

This API scan does not establish JS engine compatibility. Run the common CLI
product check and preview selftest; see references/language-compatibility.md.
"""

import argparse
from bisect import bisect_right
from collections import deque
from contextlib import nullcontext
from dataclasses import dataclass
from html.parser import HTMLParser
import json
from pathlib import Path, PurePosixPath
import posixpath
import re
from urllib.parse import unquote, urlsplit
from zipfile import BadZipFile, ZipFile

import canvas2d_policy as policy
import canvas2d_render_compat as render_compat


TOKEN = re.compile(
    r'''\s+|//[^\n]*|/\*[\s\S]*?\*/|(?P<string>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')'''
    r'''|(?P<template>`(?:\\.|[^`\\])*`)|(?P<name>[$_A-Za-z\u0080-\uffff][$\w]*)'''
    r'''|\d+(?:\.\d+)?|\?\.|=>|===|!==|==|!=|\+=|-=|\*=|/=|\+\+|--|\S''',
    re.DOTALL,
)
REGEX_VALUE = re.compile(r'/(?:\\[^\n]|\[(?:\\[^\n]|[^\\\]\n])*\]|[^/\\\[\n])+/[a-z]*')
REGEX_AFTER = {"", "(", "[", "{", ",", ";", ":", "=", "return", "=>", "?", "!", "&", "|"}
EXTENSIONS = (".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx")
GLOBALS = policy.GLOBALS | {"AudioContext", "webkitAudioContext", "TextDecoder"}
SAFE_DECODER_LABELS = {
    "utf-8", "utf8", "unicode-1-1-utf-8", "unicode11utf8", "unicode20utf8", "x-unicode20utf8",
    "ascii", "us-ascii", "latin1", "iso-8859-1", "iso8859-1", "iso88591", "iso_8859-1",
    "iso_8859-1:1987", "l1", "cp819", "ibm819", "csisolatin1", "windows-1252", "cp1252", "x-cp1252", "us",
}
RGB_CHANNEL = r"(?:[+-]?(?:\d+(?:\.\d*)?|\.\d+)%?|\$\{[^{}]+\})"
SPACE_SEPARATED_RGB = re.compile(
    rf"rgba?\(\s*{RGB_CHANNEL}\s+{RGB_CHANNEL}\s+{RGB_CHANNEL}(?:\s*/\s*{RGB_CHANNEL})?\s*\)",
    re.IGNORECASE,
)
SYNTH_METHODS = {"createOscillator", "createPeriodicWave", "createConstantSource"}
SYNTH_CALLS = {"zzfx", "zzfxG", "zzfxM", "jsfxr", "sfxr", "registerProcessor"}
DRAG_EVENTS = {"pointermove", "touchmove", "mousemove", "onTouchMove"}
PCM_WRITES = {"=", "+=", "-=", "*=", "/=", "++", "--"}


@dataclass(frozen=True)
class Token:
    text: str
    kind: str
    line: int


def tokenize(source, first_line=1):
    breaks = [match.start() for match in re.finditer("\n", source)]
    tokens = []
    end = 0
    while match := TOKEN.match(source, end):
        value = match[0]
        end = match.end()
        if value.isspace() or value.startswith(("//", "/*")):
            continue
        previous = tokens[-1].text if tokens else ""
        if value == "/" and previous in REGEX_AFTER:
            regex = REGEX_VALUE.match(source, match.start())
            if regex:
                end = regex.end()
                value = regex[0]
        kind = match.lastgroup or "other"
        tokens.append(Token(value, kind, first_line + bisect_right(breaks, match.start())))
    return tokens


def delimiters(tokens):
    stack = []
    pairs = {}
    closes = {"(": ")", "[": "]", "{": "}"}
    for index, token in enumerate(tokens):
        if token.text in closes:
            stack.append(index)
        elif stack and token.text == closes[tokens[stack[-1]].text]:
            opening = stack.pop()
            pairs[opening] = index
            pairs[index] = opening
    return pairs


def literal(token):
    if token.kind == "string" or (token.kind == "template" and "${" not in token.text):
        return token.text[1:-1]
    return None


class ScriptTags(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.scripts = []
        self.inline = []
        self.resources = []
        self.inside = False

    def handle_starttag(self, tag, attrs):
        options = dict(attrs)
        if tag in ("img", "audio", "video", "source", "track", "iframe", "embed"):
            for attribute in ("src", "poster"):
                if options.get(attribute):
                    self.resources.append((options[attribute], self.getpos()[0]))
        elif tag == "link" and options.get("href") and set((options.get("rel") or "").lower().split()) & {
            "stylesheet", "icon", "manifest", "preload", "modulepreload", "prefetch", "preconnect", "dns-prefetch",
        }:
            self.resources.append((options["href"], self.getpos()[0]))
        if tag != "script":
            return
        script_type = (options.get("type") or "").strip().lower()
        if script_type not in ("", "module", "text/javascript", "application/javascript"):
            return
        if options.get("src"):
            self.scripts.append((options["src"], self.getpos()[0]))
        else:
            self.inside = True

    def handle_endtag(self, tag):
        if tag == "script":
            self.inside = False

    def handle_data(self, data):
        if self.inside and data.strip():
            self.inline.append((data, self.getpos()[0]))


class Candidate:
    def __init__(self, path, archive):
        self.directory = path
        self.archive = archive
        self.prefix = ""
        if archive:
            self.names = set(archive.namelist())
            roots = sorted(name for name in self.names if name.endswith("/game.js")
                           and name[:-len("game.js")] + "game.json" in self.names)
            if "game.js" not in self.names and len(roots) == 1:
                self.prefix = roots[0][:-len("game.js")]

    def file(self, name):
        path = (self.directory / name).resolve()
        if not path.is_relative_to(self.directory):
            raise ValueError(f"路径超出候选目录: {name}")
        return path

    def exists(self, name):
        if self.archive:
            return self.prefix + name in self.names
        return self.file(name).is_file()

    def read(self, name):
        if self.archive:
            return self.archive.read(self.prefix + name).decode("utf-8-sig")
        return self.file(name).read_text(encoding="utf-8-sig")

    def local_path(self, owner, requested):
        try:
            address = urlsplit(requested)
        except ValueError:
            return None
        if address.scheme or address.netloc or not address.path:
            return None
        path = unquote(address.path)
        if "\\" in path:
            return None
        name = posixpath.normpath(path.lstrip("/") if path.startswith("/")
                                  else posixpath.join(posixpath.dirname(owner), path))
        if name == ".." or name.startswith("../"):
            return None
        return name

    def resolve(self, owner, requested):
        name = self.local_path(owner, requested)
        if name is None:
            return None
        options = [name] if name.endswith(EXTENSIONS) else [
            name + ext for ext in EXTENSIONS
        ] + [posixpath.join(name, "index" + ext) for ext in EXTENSIONS]
        return next((option for option in options if self.exists(option)), None)

    def resource_exists(self, owner, requested):
        for base in (owner, ""):
            name = self.local_path(base, requested)
            try:
                if name and self.exists(name):
                    return True
            except ValueError:
                continue
        return False

    def entries(self):
        if self.exists("game.js"):
            entries = ["game.js"]
            if self.exists("game.json"):
                config = json.loads(self.read("game.json"))
                for package in config.get("subPackages", config.get("subpackages", [])):
                    root = package["root"]
                    entries.append(posixpath.join(root, "game.js"))
            return entries
        if self.exists("index.html"):
            entries = ["index.html"]
            if self.exists("openplay.json"):
                config = json.loads(self.read("openplay.json"))
                for path in [config.get("detailEntry"), *(package["entry"] for package in config.get("subPackages", []))]:
                    if path:
                        entry = self.resolve("index.html", path)
                        if not entry:
                            raise ValueError(f"找不到 openplay.json 声明的分包入口: {path}")
                        entries.append(entry)
            return entries
        raise ValueError("找不到 game.js 或 index.html，请用 --entry 指定候选入口")


def module_references(tokens):
    for index, token in enumerate(tokens):
        before = tokens[index - 1].text if index else ""
        if before in (".", "?.") or index + 1 >= len(tokens):
            continue
        next_token = tokens[index + 1]
        if token.text in ("import", "require") and next_token.text == "(":
            target = tokens[index + 2] if index + 2 < len(tokens) else None
            yield literal(target) if target else None, token.line
        elif token.text in ("import", "from") and literal(next_token) is not None:
            yield literal(next_token), token.line


class ModuleScan:
    def __init__(self, filename, tokens, profiles, emit, record_use, business_policy):
        self.filename = filename
        self.tokens = tokens
        self.pairs = delimiters(tokens)
        self.profiles = profiles
        self.report = emit
        self.record_use = record_use
        self.business_policy = business_policy
        self.scopes = [{}]
        self.has_drag = any((literal(token) or token.text) in DRAG_EVENTS for token in tokens)
        self.guards = self.find_guards()

    def at(self, index):
        return self.tokens[index].text if 0 <= index < len(self.tokens) else ""

    def binding(self, name):
        for scope in reversed(self.scopes):
            if name in scope:
                return scope[name]
        return ("global", name) if name in GLOBALS else ("unknown", None)

    def assign(self, name, value, declaration):
        scope = self.scopes[-1]
        if not declaration:
            scope = next((item for item in reversed(self.scopes) if name in item), scope)
        scope[name] = value

    def value(self, index):
        token = self.tokens[index]
        value = literal(token)
        if value is None and token.kind == "name":
            kind, known = self.binding(token.text)
            return known if kind == "literal" else None
        return value

    def member(self, index):
        optional = self.at(index) == "?."
        if self.at(index) in (".", "?.") and self.at(index + 1) not in ("[", "(", ""):
            return self.at(index + 1), index + 2, optional
        bracket = index + int(optional)
        end = self.pairs.get(bracket)
        if self.at(bracket) == "[" and end is not None:
            return self.value(bracket + 1) if end == bracket + 2 else None, end + 1, optional
        return None, index, optional

    def issue(self, level, rule, token, api, fix, target=None):
        self.report(level, rule, self.filename, token.line, api, fix, target)

    def find_guards(self):
        guards = []
        for index, token in enumerate(self.tokens):
            if token.text != "if" or self.at(index + 1) != "(":
                continue
            close = self.pairs.get(index + 1, -1)
            if close != index + 8 or self.at(index + 2) != "typeof" or self.at(index + 4) != ".":
                continue
            if self.at(index + 6) not in ("==", "===") or literal(self.tokens[index + 7]) != "function":
                continue
            start = close + 1
            end = self.pairs.get(start, -1)
            other = self.pairs.get(end + 2, -1)
            if self.at(start) == "{" and self.at(end + 1) == "else" and self.at(end + 2) == "{" and other > end + 3:
                guards.append((start, end, self.at(index + 3), self.at(index + 5)))
        return guards

    def is_guarded(self, index, name, method):
        return any(start < index < end and name == receiver and method == member
                   for start, end, receiver, member in self.guards)

    def canvas_member(self, index, member, called, optional, args):
        token = self.tokens[index]
        if member is None:
            self.issue("warning", "canvas2d.unresolved-call", token, "Canvas2D[动态成员]", "核实动态成员及实际调用的重载。")
            return
        if self.at(index - 1) == "typeof":
            return
        if self.has_drag and called and member == "clearRect":
            rect = "".join(args)
            if re.fullmatch(r"0,0,(?:\w+\.)?(?:width|innerWidth),(?:\w+\.)?(?:height|innerHeight)", rect):
                self.issue("warning", "canvas2d.drag-full-clear", token, member, "核实拖动是否触发整屏清除和静态层重绘；拖动实测后判定。")
        for target, profile in self.profiles.items():
            if member in profile["unavailable_2d"]:
                review = optional or self.is_guarded(index, token.text, member)
                self.issue("warning" if review else "error",
                           "canvas2d.verify-fallback" if review else "canvas2d.unsupported-member",
                           token, member, profile["unavailable_2d"][member], target)
            elif member in profile["review_2d"] and called:
                self.issue("warning", "canvas2d.unverified-method", token, member, profile["review_2d"][member], target)

    def global_call(self, token, name, optional=False):
        for target, profile in self.profiles.items():
            if name in profile["unavailable_globals"]:
                self.record_use(self.filename, token.line, "global." + name)
                self.issue("warning" if optional else "error", "host.unavailable-api", token,
                           name, profile["unavailable_globals"][name], target)

    def observe(self, index, kind, owner, member, after, close, optional):
        token = self.tokens[index]
        called = close is not None
        self.business_policy.member(self, token, kind, owner, member, after, close)
        if kind == "canvas2d":
            if member is not None and self.at(index - 1) != "typeof":
                self.record_use(self.filename, token.line, "CanvasRenderingContext2D." + member)
            args = [part.text for part in self.tokens[after + 1:close]] if called and member == "clearRect" else []
            self.canvas_member(index, member, called, optional, args)
        elif kind == "global" and owner in ("window", "GameGlobal", "globalThis") and called:
            self.global_call(token, member, optional)
        elif kind == "audio" and called and member in SYNTH_METHODS:
            self.issue("error", "audio.runtime-synthesis", token, member, "离线渲染为包内静态音轨，运行时按事件播放。")
        elif (kind == "audio" and
              (member == "audioWorklet" or (called and member == "createScriptProcessor"))):
            if "web-policy-v1" in self.profiles:
                self.issue("error", "host.unavailable-api", token, member, "核实处理用途；合成音频离线渲染为包内资源。", "web-policy-v1")
        elif (kind == "audio-buffer" and called and member == "copyToChannel") or (
            kind == "samples" and (self.at(after) in PCM_WRITES or (called and member in ("set", "fill", "copyWithin")))
        ):
            self.issue("warning", "audio.review-pcm-write", token, member or "PCM 写入", "追踪 PCM 数据来源与播放路径；确认运行时合成时转为包内静态音频。")
        if member and (called or (kind == "audio" and member == "audioWorklet")):
            receiver = {"audio": "AudioContext", "audio-buffer": "AudioBuffer"}.get(kind)
            if kind == "global" and owner == "dy":
                receiver = "dy"
            if receiver:
                self.record_use(self.filename, token.line, f"{receiver}.{member}")

    def expression(self, index, inspect=False):
        if index >= len(self.tokens):
            return "unknown", None
        if self.at(index) == "new":
            index += 1
        if index >= len(self.tokens):
            return "unknown", None
        token = self.tokens[index]
        text = literal(token)
        if text is not None:
            return "literal", text
        kind, owner = self.binding(token.text)
        position = index + (2 if self.at(index + 1) == "?." and self.at(index + 2) == "(" else 1)
        if self.at(position) == "(" and position in self.pairs:
            close = self.pairs[position]
            if inspect and (kind == "global" or not any(token.text in scope for scope in self.scopes)):
                self.global_call(token, token.text)
                if owner:
                    self.business_policy.call(self, token, owner, position, close)
            if inspect and token.text in SYNTH_CALLS:
                self.record_use(self.filename, token.line, "global." + token.text)
                self.issue("warning", "audio.review-synthesis-call", token, token.text,
                           "核实调用来源和输出；运行时合成的音频需转为包内静态文件。")
            if kind == "global" and owner in ("AudioContext", "webkitAudioContext"):
                kind, owner = "audio", None
            else:
                kind, owner = policy.constructed(owner) or ("unknown", None)
            position = close + 1
        while True:
            member, end, optional = self.member(position)
            if end == position:
                if not inspect and self.at(position) in ("?", "|", "&", "+", "-", "*", "/"):
                    return "unknown", None
                return kind, owner
            optional_call = self.at(end) == "?." and self.at(end + 1) == "("
            call = end + int(optional_call)
            close = self.pairs.get(call) if self.at(call) == "(" else None
            policy_binding = policy.member_binding(kind, owner, member)
            if inspect:
                self.observe(index, kind, owner, member, call, close, optional or optional_call)
                if policy_binding and close is not None:
                    self.business_policy.call(self, token, policy_binding[1], call, close)
            if close is None:
                kind, owner = policy_binding or ("unknown", None)
                position = end
                continue
            if member == "getContext" and close > call + 1:
                canvas_type = self.value(call + 1)
                kind = "canvas2d" if canvas_type == "2d" else "unknown"
                if inspect and kind == "canvas2d":
                    self.record_use(self.filename, token.line, "Canvas.getContext(2d)")
                if inspect and (canvas_type is None or canvas_type in ("webgl", "experimental-webgl", "webgl2", "webgpu")):
                    self.issue("warning", "canvas2d.review-renderer", token, canvas_type or "getContext(动态类型)",
                               "查明运行路径及出画后端；最终 Feed 和详情需由 Canvas 2D 绘制。")
            elif kind == "global" and owner == "dy" and member == "getAudioContext":
                kind = "audio"
            elif kind == "global" and owner in ("window", "globalThis") and member in ("AudioContext", "webkitAudioContext"):
                kind = "audio"
            elif kind == "audio" and member in ("createBuffer", "decodeAudioData"):
                kind = "audio-buffer" if member == "createBuffer" else "unknown"
            elif kind == "audio-buffer" and member == "getChannelData":
                kind = "samples"
            else:
                result = policy.constructed(policy_binding[1]) if policy_binding else None
                kind = result[0] if result else "unknown"
            owner = None
            position = close + 1

    def enter_scope(self, index):
        scope = {}
        previous = index - 1
        if self.at(previous) == "=>":
            previous -= 1
            if self.tokens[previous].kind == "name":
                scope[self.at(previous)] = ("unknown", None)
        if self.at(previous) == ")" and previous in self.pairs:
            opening = self.pairs[previous]
            if self.at(opening - 1) not in ("if", "while", "switch", "for", "with"):
                for position in range(opening + 1, previous):
                    if self.tokens[position].kind == "name" and self.at(position - 1) in ("(", ","):
                        name = self.at(position)
                        scope[name] = ("global", name) if name == policy.BRIDGE_WINDOW else ("unknown", None)
        self.scopes.append(scope)

    def check_decoder(self, index, token):
        receiver = self.at(index + 1)
        kind, owner = self.binding(receiver)
        if kind != "global":
            return
        if owner in ("window", "globalThis", "GameGlobal", policy.BRIDGE_WINDOW):
            member, call, _ = self.member(index + 2)
        else:
            member, call = owner, index + 2
        close = self.pairs.get(call)
        if member != "TextDecoder" or self.at(call) != "(" or close is None or close == call + 1:
            return
        label = self.value(call + 1) if close == call + 2 or self.at(call + 2) == "," else None
        if label is not None and label.strip().lower() in SAFE_DECODER_LABELS:
            return
        self.issue("warning", "canvas2d.review-text-decoder", token,
                   f"TextDecoder({label})" if label is not None else "TextDecoder(动态编码)",
                   "核实包内字节编码。真机兼容层支持 UTF-8 / ASCII / Latin-1 (windows-1252)，其余编码需转码或验证包内解码器。")

    def scan(self):
        for index, token in enumerate(self.tokens):
            if token.text == "new":
                self.check_decoder(index, token)
            if token.kind in ("string", "template") and SPACE_SEPARATED_RGB.fullmatch(token.text[1:-1].strip()):
                self.issue("warning", "canvas2d.review-rgb-syntax", token, "rgb()/rgba() 空格语法",
                           "新版 CLI 适配层已内置空格语法归一化兜底；若用于 Canvas 2D 填充/描边/渐变，仍建议改用逗号分隔 RGB/RGBA 或十六进制以确保全版本一致。")
            if token.text == "{":
                self.enter_scope(index)
            elif token.text == "}" and len(self.scopes) > 1:
                self.scopes.pop()
            if token.kind != "name" or self.at(index - 1) in (".", "?."):
                if token.kind == "template" and "${" in token.text and re.search(r"\b(?:getContext|createOscillator|createBuffer)\b", token.text):
                    self.issue("warning", "source.unresolved-expression", token, "模板插值", "核实插值中的运行时调用。")
                continue
            previous = self.at(index - 1)
            if previous in ("function", "class"):
                self.assign(token.text, ("unknown", None), declaration=True)
                continue
            if self.at(index + 1) == "=":
                self.assign(token.text, self.expression(index + 2), previous in ("const", "let", "var"))
            elif previous in ("const", "let", "var"):
                self.assign(token.text, ("unknown", None), declaration=True)
            elif self.at(index + 1) in ("(", ".", "?.", "["):
                self.expression(index, inspect=True)


def audit_progress(path, files, emit):
    rows = {}
    in_section = False
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        if line.strip() == "## API 逐文件核对":
            in_section = True
            continue
        if in_section and line.startswith("## "):
            break
        if not in_section or not line.lstrip().startswith("|"):
            continue
        cells = re.split(r"(?<!\\)\|", line.strip().strip("|"))
        if len(cells) != 4:
            continue
        name, apis, status, evidence = (cell.strip() for cell in cells)
        rows.setdefault(name.strip("`"), []).append((set(re.findall(r"`([^`]+)`", apis)), status, evidence))
    if not in_section:
        raise ValueError('progress.md 缺少「## API 逐文件核对」段落')

    reviewed = 0
    missing = []
    placeholders = {"", "待核对", "待填写", "待验证", "-", "—"}
    for item in files:
        name = item["file"]
        occurrences = rows.get(name, [])
        present, status, evidence = occurrences[0] if len(occurrences) == 1 else (set(), "", "")
        absent = sorted(set(item["uses"]) - present)
        if absent or status in placeholders or evidence in placeholders:
            reason = "该文件需要恰好一条完整记录" if len(occurrences) != 1 else "补齐 API、目标阶段结论和改动证据"
            missing.append({"file": name, "uses": absent, "reason": reason})
            line = min(line for locations in item["locations"].values() for line in locations)
            emit("error", "canvas2d.progress-incomplete", name, line, ", ".join(absent) or name, reason)
        else:
            reviewed += 1
    return dict(complete=not missing, listed=len(files), reviewed=reviewed, missing=missing)


def inspect(candidate, profiles, explicit_entries, progress):
    entries = explicit_entries or candidate.entries()
    queue = deque(entries)
    scanned = set()
    findings = {}
    uses = {}

    def emit(level, rule, file, line, api, fix, target=None):
        key = (level, rule, file, line, api, target)
        findings[key] = dict(level=level, rule=rule, file=file, line=line, api=api, fix=fix, target=target)

    business_policy = policy.BusinessPolicy(emit, candidate.resource_exists)

    def add_reference(owner, requested, line):
        if requested and policy.URL_SCHEME.match(requested.strip()):
            business_policy.path(owner, line, requested, requested)
            return
        result = candidate.resolve(owner, requested) if requested else None
        if result:
            queue.append(result)
        else:
            emit("warning", "source.unresolved-module", owner, line, requested or "动态模块路径",
                 "确认实际依赖；可用 --entry 补扫其本地入口，或检查打包后的 ZIP。")

    def scan_source(name, source, line):
        tokens = tokenize(source, line)
        for requested, location in module_references(tokens):
            add_reference(name, requested, location)
        scan = ModuleScan(name, tokens, profiles, emit, record_use, business_policy)
        scan.scan()
        render_compat.review(scan)

    def record_use(name, line, api):
        uses.setdefault(name, {}).setdefault(api, set()).add(line)

    while queue:
        name = queue.popleft()
        if name in scanned:
            continue
        if (PurePosixPath(name).is_absolute() or ".." in PurePosixPath(name).parts or "\\" in name
                or not candidate.exists(name)):
            raise ValueError(f"候选入口缺失或路径无效: {name}")
        scanned.add(name)
        source = candidate.read(name)
        if name.endswith(".html"):
            html = ScriptTags()
            html.feed(source)
            for requested, line in html.scripts:
                add_reference(name, requested, line)
            for requested, line in html.resources:
                business_policy.path(name, line, requested, requested)
            for inline_source, line in html.inline:
                scan_source(name, inline_source, line)
        else:
            scan_source(name, source, 1)

    files = [dict(file=name, uses=sorted(members), locations={api: sorted(lines) for api, lines in sorted(members.items())})
             for name, members in sorted(uses.items())]
    audit = audit_progress(progress, files, emit) if progress else None
    issues = sorted(findings.values(), key=lambda item: (item["file"], item["line"], item["rule"], item["target"] or ""))
    errors = [item for item in issues if item["level"] == "error"]
    warnings = [item for item in issues if item["level"] == "warning"]
    result = dict(ok=not errors, input=str(candidate.directory), entries=entries, scanned_files=sorted(scanned),
                  files=files, targets={name: profile["evidence"] for name, profile in profiles.items()},
                  errors=errors, warnings=warnings)
    if audit is not None:
        result["progress_audit"] = audit
    return result


def main():
    config = json.loads(Path(__file__).with_name("canvas2d-capabilities.json").read_text(encoding="utf-8"))["profiles"]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidate", type=Path, help="candidate directory or ZIP")
    parser.add_argument("--entry", action="append", help="override automatic entry detection; repeat for multiple entries")
    parser.add_argument("--target", choices=config, action="append", help="target profile; default: web-policy-v1")
    parser.add_argument("--progress", type=Path, help="require one API review row per inventoried source file")
    args = parser.parse_args()
    path = args.candidate.resolve()
    profiles = {name: config[name] for name in args.target or ["web-policy-v1"]}
    try:
        with (ZipFile(path) if path.suffix.lower() == ".zip" else nullcontext()) as archive:
            if archive is None and not path.is_dir():
                raise ValueError("candidate must be an existing directory or ZIP")
            result = inspect(Candidate(path, archive), profiles, args.entry, args.progress)
    except (OSError, ValueError, KeyError, TypeError, BadZipFile) as error:
        print(json.dumps({"ok": False, "input": str(path), "error": str(error)}, ensure_ascii=False, indent=2))
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
