# /// script
# requires-python = ">=3.10"
# dependencies = ["qrcode[pil]>=7,<9"]
# ///
"""Device-side iPhone setup and Android wireless debugging guide."""
import argparse
import base64
import io
import ipaddress
import json
import os
import platform
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import qrcode

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import download_ios_ddi

STEPS = ["连接 USB 设备", "信任电脑", "开启开发者模式", "挂载开发者镜像", "启用无线调试", "扫码或输入地址", "拔线验证"]
GUIDE_IMAGES = {"/images/" + path.name: path for path in Path(__file__).with_name("images").glob("*")
                if path.suffix in (".png", ".jpg", ".webp")}
USB_STEPS = STEPS[:4] + ["验证数据线连接"]
SETUP_STEPS = {"communication": 1, "device": 1, "pairing": 1, "version": 1,
               "developer_mode_menu": 2, "developer_mode": 2, "developer_image": 3,
               "device_tunnel": 3, "developer_service": 3}


def command(*args):
    result = subprocess.run(args, capture_output=True, text=True, encoding="utf-8")
    if result.returncode:
        raise RuntimeError((result.stderr or result.stdout).strip() or f"命令退出码 {result.returncode}")
    return result.stdout.strip()


def phone_address(value):
    ip = ipaddress.IPv4Address(value.strip())
    if ip.is_unspecified or ip.is_multicast or ip.is_loopback or int(ip) == 0xffffffff:
        raise ValueError("请填写手机 Wi-Fi 设置中的 IPv4 地址")
    return str(ip)


def network_hint(address):
    """Use the actual outgoing IPv4 interface, including on multi-NIC hosts."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect((address, 62078))
            local = sock.getsockname()[0]
        if platform.system() == "Windows":
            prefix = command("powershell.exe", "-NoProfile", "-Command",
                             f"(Get-NetIPAddress -AddressFamily IPv4 -IPAddress '{local}' | Select-Object -First 1).PrefixLength")
        else:
            interfaces = command("ifconfig")
            mask = re.search(r"\binet " + re.escape(local) + r" netmask (0x[0-9a-fA-F]+)", interfaces)
            if not mask:
                return f"电脑出口 {local}，手机 {address}；未取得子网掩码。"
            prefix = str(ipaddress.IPv4Address(int(mask[1], 16)))
        subnet = ipaddress.IPv4Interface(f"{local}/{prefix}").network
        if ipaddress.IPv4Address(address) in subnet:
            return f"电脑 {local} 与手机 {address} 同属 {subnet}。请检查 Wi-Fi 是否允许设备互访。"
        return (f"电脑 {local} 所在子网为 {subnet}，手机 {address} 在该子网之外。"
                "网段间访问策略或设备对跨网段调试的限制可能影响连接；可切到同一可互访子网再试。")
    except (OSError, RuntimeError, ValueError):
        return f"未取得到 {address} 的出口或子网信息。"


def android_endpoint(value):
    address, _, port = value.rpartition(":")
    if not port.isascii() or not port.isdecimal() or not 0 < int(port) <= 65535:
        raise ValueError("请输入手机显示的 IPv4 地址和端口")
    return f"{phone_address(address)}:{port}"


class AndroidPairing:
    def __init__(self, cli):
        self.cli = cli
        self.adb = os.environ.get("PERF_ADB_PATH") or "adb"
        self.lock = threading.Lock()
        self.name = self.code = self.guid = self.qr = ""

    def handle(self, data):
        with self.lock:
            action = data["action"]
            if action == "qr":
                command(self.adb, "start-server")
                if not self.qr:
                    self.name = "studio-" + secrets.token_hex(8)
                    self.code = f"{secrets.randbelow(1000000):06d}"
                    png = io.BytesIO()
                    qrcode.make(f"WIFI:T:ADB;S:{self.name};P:{self.code};;").save(png, format="PNG")
                    self.qr = base64.b64encode(png.getvalue()).decode()
                return {"qr": self.qr}
            if action == "poll":
                if not self.qr:
                    return {}
                for line in command(self.adb, "mdns", "services").splitlines():
                    fields = line.split()
                    if len(fields) == 3 and fields[0] == self.name and fields[1].rstrip(".") == "_adb-tls-pairing._tcp":
                        address, code = fields[2], self.code
                        break
                else:
                    return {}
            elif action == "pair":
                address, code = android_endpoint(data["address"]), data["code"]
                if not re.fullmatch(r"[0-9]{6}", code):
                    raise ValueError("请输入手机显示的六位配对码")
            elif action == "verify":
                serial = data.get("address", "").strip()
                if serial:
                    serial = android_endpoint(serial)
                    command(self.adb, "connect", serial)
                else:
                    if not self.guid:
                        raise ValueError("请先配对，或输入无线调试主页面的连接地址")
                    devices = [line.split() for line in command(self.adb, "devices").splitlines()]
                    serial = next((row[0] for row in devices if len(row) == 2 and row[1] == "device"
                                   and row[0].rstrip(".") == self.guid + "._adb-tls-connect._tcp"), "")
                    if not serial:
                        raise ValueError("尚未发现无线连接，请输入手机无线调试主页面的连接地址")
                model = command(self.adb, "-s", serial, "shell", "getprop", "ro.product.model")
                return {"message": f"无线连接已验证 · {model} · {serial}"}
            else:
                raise ValueError("未知的 Android 配对操作")
            self.qr = self.code = self.name = self.guid = ""
            result = subprocess.run([*self.cli, "device", "wireless", "pair", "android", "--address",
                                     android_endpoint(address), "--json"], input=code + "\n",
                                    capture_output=True, text=True, encoding="utf-8")
            if result.returncode:
                raise RuntimeError((result.stderr or result.stdout).strip())
            self.guid = json.loads(result.stdout)["deviceGuid"]
            return {"message": f"配对成功 · {self.guid}"}


class Wizard:
    def __init__(self, proxy, cli, host_ip, image, device_platform="ios"):
        self.proxy, self.cli, self.host_ip, self.image = proxy, cli, host_ip, image
        self.lock = threading.Condition()
        self.revision = 0
        self.state = dict(platform=device_platform, step=0, message="插入数据线，解锁 iPhone 后刷新设备。", udid="", devices=[],
                          busy=False, error="", qr="", address="", done=False, history=[])
        self.windows = platform.system() == "Windows"
        self.state.update(windows=self.windows, pcReady=not self.windows, wired=False, connection="usb", hint="")
        if self.windows:
            self.state["message"] = "先准备 Windows 的 Apple 设备驱动、服务和签名证书。"
        self.token = ""
        self.android = AndroidPairing(cli)
        self.scan_port = 0

    def update(self, transient=False, **values):
        with self.lock:
            self.state.update(values)
            self.revision += 1
            self.lock.notify_all()
            message = values.get("error") or values.get("message")
            if message and not transient:
                self.state["history"].append(f"{time.strftime('%H:%M:%S')}  {message}")

    def steps(self):
        return USB_STEPS if self.state["connection"] == "usb" else STEPS

    def usb(self):
        return json.loads(command(self.proxy, "-list-usb"))

    def action(self, action, udid="", address=""):
        with self.lock:
            s = self.state
            if action == "recheck":
                if s["busy"] or s["platform"] != "ios":
                    return
                self.update(busy=True, done=False, wired=False, error="", hint="", qr="",
                            message="正在重新检测设备状态，请保持手机解锁。")
                self.start_worker(self.recheck)
                return
            if s["busy"] or s["done"]:
                raise ValueError("请等待当前步骤完成")
            if action == "pc" and not s["pcReady"]:
                work = self.prepare_pc
            elif not s["pcReady"]:
                raise ValueError("请先完成 Windows 电脑初始化")
            elif action == "manual" and s["step"] == 5:
                address = phone_address(address)
                self.token = ""
                self.update(address=address, qr="", message=f"正在核对 {address} 的无线设备身份")
                work = self.advance
            elif action == "wired" and s["step"] in (5, 6) and s["error"]:
                self.update(connection="usb", step=4)
                work = self.verify_usb
            elif action == "refresh" and s["step"] == 0:
                work = self.refresh
            elif action in ("start", "start-wired") and s["step"] == 0 and udid in [d["id"] for d in s["devices"]]:
                self.update(udid=udid, step=1, connection="usb" if action == "start-wired" else "wireless")
                work = self.advance
            elif action == "retry" and s["udid"] and s["error"]:
                work = self.advance
            elif action == "rescan" and s["step"] == 5:
                self.token = ""
                self.update(address="", qr="")
                work = self.advance
            else:
                raise ValueError("操作与当前步骤不匹配")
            self.update(busy=True, error="", hint="")
            self.start_worker(work)

    def start_worker(self, work):
        self.worker = threading.Thread(target=self.run, args=(work,), daemon=True)
        self.worker.start()

    def run(self, work):
        try:
            work()
        except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired) as exc:
            hint = ""
            error = str(exc).lower()
            if self.state["step"] == 3 and ("gs.apple.com" in error or "requestticket" in error) and any(
                    marker in error for marker in ("failed to send request", "timeout", "timed out",
                                                  "deadline exceeded", "x509", "certificate",
                                                  "no such host", "connection refused", "connection reset",
                                                  "network is unreachable", "tls handshake")):
                hint = "向 Apple 申请手机签名时连接失败，可能与 VPN、代理、网络或证书有关。若正在使用 VPN，可先断开或切换网络，再点击「重新检测」。已下载的镜像会复用，请保持手机解锁和数据线连接。"
            if self.state["step"] in (5, 6):
                if work == self.advance and self.state["address"]:
                    hint = network_hint(self.state["address"]) + " "
                hint += "保留或重新接入 USB 数据线，可选择「使用 USB 调试」。"
            self.update(error=str(exc), hint=hint)
        finally:
            with self.lock:
                if self.state["busy"] and self.worker is threading.current_thread():
                    self.update(busy=False)

    def prepare_pc(self):
        self.update(message="正在初始化 Windows 电脑；如系统弹出管理员授权，请确认。")
        result = subprocess.run([*self.cli, "setup", "ios", "pc", "--json"],
                                capture_output=True, text=True, encoding="utf-8")
        try:
            report = json.loads(result.stdout)
        except ValueError:
            raise RuntimeError((result.stderr or result.stdout).strip() or "电脑初始化未返回结果")
        for step in report.get("steps", []):
            self.update(message=step["message"])
        if result.returncode or not report.get("ready"):
            raise RuntimeError(self.state["message"] if report.get("steps") else str(report))
        self.update(pcReady=True, message="Windows 电脑环境已就绪。")
        self.refresh()

    def verify_usb(self):
        udid = self.state["udid"]
        if udid not in self.usb():
            raise RuntimeError("请插入所选 iPhone 的 USB 数据线，再验证有线连接。")
        self.read_processes(udid)
        if udid not in self.usb():
            raise RuntimeError("USB 已断开，请重新连接。")
        self.token = ""
        self.update(step=4, connection="usb", wired=True, done=True, qr="", message="数据线连接已就绪，请保持手机解锁和数据线连接。")

    def recheck(self):
        """Read current readiness without pairing, mounting or enabling anything."""
        udid = self.state["udid"]
        if not self.state["pcReady"] or not udid:
            self.update(step=0)
            if self.state["pcReady"]:
                self.refresh()
            else:
                self.update(message="请先初始化 Windows 电脑环境，再检测设备。")
            return
        ids = self.usb()
        if self.state["connection"] == "wireless" and udid not in ids:
            self.update(step=6)
            count = self.read_processes(udid)
            self.update(done=True, message=f"无线调试已重新验证，成功读取 {count} 个进程。")
            return
        if udid not in ids:
            self.update(step=0, devices=[])
            raise RuntimeError("USB 已断开，请重新连接并解锁所选 iPhone。")
        self.update(step=1)
        result = subprocess.run([self.proxy, "-setup", "iphone", "-device", udid, "-check"],
                                capture_output=True, text=True, encoding="utf-8", timeout=45)
        try:
            report = json.loads(result.stdout)
        except ValueError:
            raise RuntimeError(result.stderr.strip() or "设备状态检测未返回有效结果，请重试。")
        if result.returncode or not report.get("ready"):
            failed = next((item for item in report.get("steps", []) if item.get("status") == "failed"), {})
            step = {"communication": 0, "device": 0}.get(failed.get("name"),
                                                        SETUP_STEPS.get(failed.get("name"), 1))
            self.update(step=step)
            raise RuntimeError(failed.get("message") or "设备尚未就绪，请重新检测。")
        self.update(step=4)
        if self.state["connection"] == "usb":
            self.verify_usb()
        else:
            # Rechecking must not repeat wireless registration or require unplugging USB.
            self.update(message="USB 环境检查通过。无线调试尚未重新验证，请继续当前步骤。",
                        step=5 if not self.state["address"] else 6,
                        error="请继续无线连接验证，或选择使用 USB 调试。")

    def read_processes(self, udid):
        processes = json.loads(command(*self.cli, "device", "processes", "--device", udid, "--json"))
        if not isinstance(processes, list) or not processes:
            raise RuntimeError("未读到进程，请保持手机解锁后重试。")
        return len(processes)

    def refresh(self):
        ids = self.usb()
        names = {}
        if ids:
            data = json.loads(command(*self.cli, "devices", "--json"))
            names = {d["id"]: d["name"] for d in data["devices"]}
        self.update(devices=[dict(id=i, name=names.get(i, "iPhone")) for i in ids],
                    message="选择要配置的 iPhone。" if ids else "尚未发现 USB 设备，请插线、解锁后刷新。")

    def setup(self, udid):
        self.update(message="请保持 USB 连接；手机出现信任提示时，点「信任」。")
        report = self.setup_phone(udid)
        if report["ready"]:
            return
        if self.image:
            report = self.setup_phone(udid, self.image)
            if not report["ready"]:
                raise RuntimeError(report["steps"][-1]["message"])
            return
        cache = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "Library" / "Caches")
        root = cache / "gamedock-cli" / "ddi" / download_ios_ddi.REVISION
        failures = []
        for kind in report["imageTypes"]:
            # Preserve the original personalized download cache.
            image = root / "cryptex" if kind == "cryptex" else root
            try:
                self.update(step=3, message=f"正在准备 {kind} 镜像")
                download_ios_ddi.download(image, lambda message, transient=False: self.update(
                    step=3, message=message, transient=transient), image_type=kind)
            except RuntimeError as exc:
                failures.append(f"{kind}: {exc}")
            else:
                report = self.setup_phone(udid, image, kind)
                if report["ready"]:
                    return
                failures.append(f"{kind}: {report['steps'][-1]['message']}")
            self.update(message=failures[-1])
        raise RuntimeError("；".join(failures))

    def setup_phone(self, udid, image=None, kind=None):
        args = [self.proxy, "-setup", "iphone", "-device", udid, "-progress"]
        if image:
            args.extend(["-image", image])
        if kind:
            args.extend(["-image-type", kind])
        result = None
        with subprocess.Popen(args, stdout=subprocess.PIPE, text=True, encoding="utf-8") as proc:
            for line in proc.stdout:
                record = json.loads(line)
                if "steps" in record:
                    result = record
                else:
                    step = SETUP_STEPS.get(record["name"], self.state["step"])
                    self.update(step=step, message=record["message"])
        if result and (result["ready"] or result["steps"][-1].get("code") in ("image_required", "mount_failed")):
            return result
        raise RuntimeError(self.state["message"] if result else "Proxy 未返回环境准备结果")

    def advance(self):
        udid = self.state["udid"]
        if self.state["step"] <= 3:
            self.setup(udid)
            self.update(step=4)
        if self.state["connection"] == "usb":
            self.update(message="正在验证数据线连接，请保持手机解锁。")
            self.verify_usb()
            return
        if self.state["step"] == 4:
            self.update(message="正在通过 USB 启用无线调试")
        pair = [*self.cli, "device", "wireless", "pair", "ios", "--device", udid]
        if self.state["step"] == 4:
            command(*pair)
            self.update(step=5, message="无线调试已登记。先保留数据线，验证手机的 Wi-Fi 地址。")
        if self.state["step"] == 5:
            if not self.state["address"]:
                self.make_qr()
                return
            command(*pair, "--address", self.state["address"])
            self.update(step=6, message="已从 Wi-Fi 地址核对设备身份。请拔掉数据线，随后自动验证无线进程查询。")
        while udid in self.usb():
            time.sleep(1)
        count = self.read_processes(udid)
        if udid in self.usb():
            raise RuntimeError("验证期间检测到 USB 连接，请拔线后重试。")
        self.update(done=True, message=f"无线调试已就绪，成功读取 {count} 个进程。")

    def make_qr(self):
        token = secrets.token_urlsafe(24)
        png = io.BytesIO()
        qrcode.make(f"http://{self.host_ip}:{self.scan_port}/{token}").save(png, format="PNG")
        with self.lock:
            self.token = token
            self.update(qr=base64.b64encode(png.getvalue()).decode(), message="用所选 iPhone 的相机扫码并点开网页。")

    def scanned(self, path, address):
        with self.lock:
            if not self.token or path != "/" + self.token:
                return False
            self.token = ""
            self.update(address=address, qr="", error="", busy=True, message=f"收到 {address} 的扫码请求，正在核对无线设备身份")
            self.start_worker(self.advance)
            return True


def handlers(wizard, scan):
    class Handler(BaseHTTPRequestHandler):
        def reply(self, status, content, mime):
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(content)

        def do_GET(self):
            if scan:
                if wizard.scanned(self.path, self.client_address[0]):
                    self.reply(200, "已收到扫码请求，请查看电脑上的验证结果。".encode(), "text/plain; charset=utf-8")
                else:
                    self.send_error(404)
            elif self.path == "/":
                self.reply(200, Path(__file__).with_name("index.html").read_bytes(), "text/html; charset=utf-8")
            elif self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
                self.send_error(403)
            elif self.path in GUIDE_IMAGES:
                path = GUIDE_IMAGES[self.path]
                self.reply(200, path.read_bytes(), {".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp"}[path.suffix])
            elif self.path == "/events":
                self.events()
            elif self.path == "/state":
                with wizard.lock:
                    body = json.dumps(wizard.state | {"steps": wizard.steps()}).encode()
                self.reply(200, body, "application/json")
            else:
                self.send_error(404)

        def events(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            revision = -1
            try:
                while True:
                    with wizard.lock:
                        changed = wizard.lock.wait_for(lambda: revision != wizard.revision, timeout=15)
                        revision = wizard.revision
                        payload = json.dumps(wizard.state | {"steps": wizard.steps()}) if changed else None
                    self.wfile.write((f"data: {payload}\n\n" if changed else ": keepalive\n\n").encode())
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                return

        def do_POST(self):
            # Only the same-origin control page can issue commands. LAN serves scan callbacks only.
            origin = f"http://127.0.0.1:{self.server.server_port}"
            if scan or self.path not in ("/action", "/network", "/android") or self.headers.get("Origin") != origin:
                self.send_error(403)
                return
            try:
                data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                if self.path == "/android":
                    result = wizard.android.handle(data)
                    self.reply(200, json.dumps(result).encode(), "application/json")
                    return
                if self.path == "/network":
                    hint = network_hint(phone_address(data.get("address", "")))
                    self.reply(200, hint.encode(), "text/plain; charset=utf-8")
                    return
                wizard.action(data["action"], data.get("udid", ""), data.get("address", ""))
            except (KeyError, ValueError, TypeError, RuntimeError, OSError) as exc:
                self.reply(400, str(exc).encode(), "text/plain; charset=utf-8")
                return
            self.reply(200, b"{}", "application/json")

        def log_message(self, *args):
            pass
    return Handler


def resolve_proxy(override, package, cli):
    if override is not None:
        return override
    service = package / "service"
    if not (service / "lib/service.js").is_file():
        version = command(*cli, "--version")
        service = Path.home() / ".perf-mate/cache/@byted-gamedock/perf-service" / version / "package"
    # Match the CLI runtime architecture even when Python runs under Rosetta.
    target = command("node", "-p", "process.platform + '-' + process.arch")
    return service / "resources" / target / ("ios-proxy.exe" if target.startswith("win32-") else "ios-proxy")


def detect_platform(cli, requested, device):
    if requested != "auto":
        return requested
    try:
        result = subprocess.run([*cli, "devices", "--json"], capture_output=True, text=True,
                                encoding="utf-8", timeout=15)
        devices = json.loads(result.stdout)["devices"]
    except (OSError, ValueError, KeyError, subprocess.TimeoutExpired):
        if device:
            raise ValueError("未能识别指定设备的平台，请使用 --platform ios 或 android 指定")
        return "android"
    if device:
        selected = next((item for item in devices if item["id"] == device), None)
        if selected is None or selected["platform"] not in ("ios", "android"):
            raise ValueError("未找到指定的手机设备，请检查 --device 或使用 --platform 指定")
        return selected["platform"]
    # iPhone setup requires USB; unpaired Android devices are not yet visible to adb.
    return "ios" if any(item["platform"] == "ios" and item.get("state") != "unavailable" for item in devices) else "android"



def start_background(argv, workspace):
    """Detach from the host command's terminal, streams and process group."""
    directory = workspace.resolve() / ".device-wizard"
    directory.mkdir(parents=True, exist_ok=True)
    log_path = directory / "wizard.log"
    options = ({"creationflags": subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP}
               if platform.system() == "Windows" else {"start_new_session": True})
    with log_path.open("w", encoding="utf-8") as log:
        process = subprocess.Popen(argv, stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                                   close_fds=True, **options)
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        output = log_path.read_text(encoding="utf-8", errors="replace")
        if process.poll() is not None:
            raise RuntimeError(f"设备向导启动失败，日志：{log_path}\n{output[-2000:]}")
        ready = next((line for line in output.splitlines() if line.startswith("设备调试向导 http://")), None)
        if ready:
            print(ready, flush=True)
            print(f"向导已后台常驻，PID {process.pid}；日志：{log_path}", flush=True)
            stop = f"taskkill /PID {process.pid} /T" if platform.system() == "Windows" else f"kill {process.pid}"
            print(f"使用结束后停止：{stop}", flush=True)
            return
        time.sleep(0.1)
    process.terminate()
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()
    raise RuntimeError(f"设备向导启动超时，日志：{log_path}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, default=Path.cwd(), help="设备调试 Workspace 目录，默认当前目录")
    parser.add_argument("--host-ip", type=ipaddress.IPv4Address, help="手机可访问的电脑局域网 IPv4")
    parser.add_argument("--proxy", type=Path, help="本机 ios-proxy 可执行文件")
    parser.add_argument("--image", type=Path, help="本地开发者镜像目录；省略时按需下载")
    parser.add_argument("--platform", choices=("auto", "ios", "android"), default="auto",
                        help="设备平台，默认自动识别；未发现 iPhone 时进入 Android 准备步骤")
    parser.add_argument("--device", help="用已有设备 ID 自动确定目标平台")
    parser.add_argument("--background", action="store_true", help="后台常驻，终端命令结束后继续提供向导；输出地址、PID 和日志")
    parser.add_argument("--port", type=int, default=0, help="本地向导端口，默认自动分配；重启时可沿用原地址")
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("--port 必须在 0 到 65535 之间")
    if platform.system() not in ("Darwin", "Windows"):
        parser.error("支持 macOS 和 Windows 设备侧电脑")
    if args.background:
        start_background([sys.executable, str(Path(__file__).resolve()),
                          *(item for item in sys.argv[1:] if item != "--background")], args.workspace)
        return
    # A relocatable bundle can be unpacked without installing its CLI on PATH.
    adjacent = Path(__file__).resolve().parents[4] / "bin/gamedock-cli"
    if adjacent.is_file():
        cli = ["node", str(adjacent)]
    else:
        installed = shutil.which("gamedock-cli")
        if not installed:
            parser.error("找不到 gamedock-cli")
        cli = [installed]
    package = adjacent.parent.parent if adjacent.is_file() else Path(cli[0]).resolve().parent.parent
    proxy = resolve_proxy(args.proxy, package, cli)
    ip = args.host_ip
    if not ip:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("192.0.2.1", 9))
            ip = sock.getsockname()[0]
    workspace_cli = [*cli, "--workspace", str(args.workspace.resolve())]
    try:
        device_platform = detect_platform(workspace_cli, args.platform, args.device)
    except ValueError as exc:
        parser.error(str(exc))
    wizard = Wizard(proxy, workspace_cli, str(ip), args.image, device_platform)
    if args.device and device_platform == "ios":
        wizard.update(udid=args.device)
    with ThreadingHTTPServer((str(ip), 0), handlers(wizard, True)) as scan, ThreadingHTTPServer(("127.0.0.1", args.port), handlers(wizard, False)) as control:
        wizard.scan_port = scan.server_port
        threading.Thread(target=scan.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{control.server_port}/"
        print(f"设备调试向导 {url}  ·  扫码接口 {ip}", flush=True)
        if not wizard.windows and device_platform == "ios":
            wizard.action("recheck" if args.device else "refresh")
        if not args.no_browser:
            webbrowser.open(url)
        try:
            control.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
