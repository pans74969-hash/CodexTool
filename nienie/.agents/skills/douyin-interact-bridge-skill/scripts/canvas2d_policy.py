"""Static checks for the Canvas 2D business network, assets and archives."""

import re


BRIDGE_WINDOW = "__douyinInteractBridgeWin"
WINDOWS = {"window", "globalThis", "GameGlobal", BRIDGE_WINDOW}
HOSTS = {"dy", "tt", "wx"}
STORES = {"localStorage", "sessionStorage", "indexedDB"}
HOST_STORAGE = {
    "getStorage", "setStorage", "removeStorage", "clearStorage",
    "getStorageSync", "setStorageSync", "removeStorageSync", "clearStorageSync",
}
HOST_NETWORK = {"request", "downloadFile", "uploadFile", "connectSocket"}
NETWORK = {"request", "WebSocket", "EventSource", "WebTransport", "sendBeacon"}
LOADERS = {"fetch", "XMLHttpRequest", "Audio", "FontFace"}
GLOBALS = WINDOWS | HOSTS | STORES | NETWORK | LOADERS | {"navigator", "document"}
URL_SCHEME = re.compile(r"^(?:[a-z][a-z0-9+.-]*:|[/\\]{2})", re.I)
NETWORK_URL = re.compile(r"^(?:(?:https?|ftp|wss?):|[/\\]{2})", re.I)
USE_ARCHIVE = "业务存档使用 dy.loadArchive() 和 dy.saveArchive()。"
USE_PACKAGE = "使用目标场景可读取的包内文件路径。"


def member_binding(kind, owner, member):
    if kind != "global":
        return None
    if owner in WINDOWS and member in GLOBALS:
        return "global", member
    if owner in HOSTS and member in HOST_STORAGE | HOST_NETWORK | {"loadFont"}:
        return "global", f"{owner}.{member}"
    if owner == "navigator" and member == "sendBeacon":
        return "global", member
    return None


def constructed(name):
    return ("xhr", None) if name == "XMLHttpRequest" else None


class BusinessPolicy:
    def __init__(self, emit, resource_exists):
        self.emit = emit
        self.resource_exists = resource_exists

    def path(self, file, line, api, value, review_missing=False):
        if value is None:
            self.emit("warning", "canvas2d.review-resource-path", file, line, api, USE_PACKAGE)
        elif NETWORK_URL.match(value.strip()):
            self.emit("error", "canvas2d.business-network", file, line, api, USE_PACKAGE)
        elif URL_SCHEME.match(value.strip()):
            self.emit("error", "canvas2d.package-resource", file, line, api, USE_PACKAGE)
        elif not self.resource_exists(file, value):
            level, rule = ("warning", "canvas2d.review-resource-path") if review_missing else ("error", "canvas2d.package-resource")
            self.emit(level, rule, file, line, api, f"未找到包内文件 {value}。核对此路径及其加载分支。")

    def call(self, scan, token, name, opening, closing):
        member = name.rsplit(".", 1)[-1]
        if member in NETWORK | HOST_NETWORK:
            scan.issue("error", "canvas2d.business-network", token, name, "移除业务联网调用，使用包内数据或受支持的存档 API。")
        elif member in HOST_STORAGE:
            scan.issue("error", "canvas2d.archive-only", token, name, USE_ARCHIVE)
        elif name == "fetch" or member == "loadFont" or (name == "Audio" and closing > opening + 1):
            self.argument_path(scan, token, name, opening + 1)
            if name == "fetch" and scan.at(opening + 2) == "," and opening + 3 < closing:
                self.fetch_method(scan, token, opening + 3)
        elif name == "FontFace" and closing > opening + 3 and scan.at(opening + 2) == ",":
            source = scan.value(opening + 3)
            match = re.fullmatch(r'''url\(\s*['"]?([^'"()]+?)['"]?\s*\)''', source or "", re.I)
            if match:
                self.path(scan.filename, token.line, name, match[1])
            elif source is None or "url(" in source.lower():
                self.path(scan.filename, token.line, name, None)

    def fetch_method(self, scan, token, options):
        if scan.at(options) != "{":
            self.read_method(scan, token, "fetch", None)
            return
        end = scan.pairs.get(options, options)
        index = options + 1
        while index < end:
            if scan.at(index - 1) in ("{", ","):
                if scan.at(index) in (".", "["):
                    self.read_method(scan, token, "fetch", None)
                elif (scan.value(index) or scan.at(index)) == "method":
                    value = scan.value(index + 2) if scan.at(index + 1) == ":" and scan.at(index + 3) in (",", "}") else None
                    self.read_method(scan, token, "fetch", value)
            index = scan.pairs.get(index, index) + 1 if scan.at(index) in ("{", "(", "[") else index + 1

    def read_method(self, scan, token, api, method):
        if method is None:
            scan.issue("warning", "canvas2d.review-resource-path", token, api, "核实请求方法，仅读取包内文件。")
        elif method.upper() not in ("GET", "HEAD"):
            scan.issue("error", "canvas2d.package-resource", token, api, "仅读取包内文件，移除写入型请求。")

    def argument_path(self, scan, token, api, argument):
        value = scan.value(argument)
        external = value and URL_SCHEME.match(value.strip())
        if not external and scan.at(argument + 1) not in (",", ")"):
            value = None
        self.path(scan.filename, token.line, api, value)

    def member(self, scan, token, kind, owner, member, after, close):
        if kind == "global" and (owner in STORES or (owner == "document" and member == "cookie")):
            if member:
                scan.issue("error", "canvas2d.archive-only", token, f"{owner}.{member}", USE_ARCHIVE)
        elif kind == "xhr" and member == "open" and close is not None:
            api = "XMLHttpRequest.open"
            if scan.at(after + 2) == ",":
                self.read_method(scan, token, api, scan.value(after + 1))
                self.argument_path(scan, token, api, after + 3)
            else:
                self.path(scan.filename, token.line, api, None)
        elif member == "src" and scan.at(after) == "=":
            value = scan.value(after + 1)
            if value and (URL_SCHEME.match(value.strip()) or scan.at(after + 2) not in ("+", "?", "|", "&")):
                self.path(scan.filename, token.line, ".src", value, review_missing=True)
