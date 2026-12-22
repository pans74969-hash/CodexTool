"""Run the Godot packaging tools from an installed skill or repository checkout."""
import argparse
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys

if __name__ == "__main__":
    parser = argparse.ArgumentParser(add_help=False, allow_abbrev=False)
    parser.add_argument("--lane")
    args, tool_args = parser.parse_known_args()
    name = "douyin-interact-bridge-cli"
    cli = shutil.which(name)
    if cli is None:
        if os.name == "nt" and os.environ.get("LOCALAPPDATA"):
            cli = Path(os.environ["LOCALAPPDATA"]) / "Programs" / name / (name + ".exe")
        else:
            cli = Path.home() / ".local/bin" / name
    lane_args = ["--lane", args.lane] if args.lane else []
    try:
        status = subprocess.run([cli, *lane_args, "auth", "status", "--require-access"], stdout=sys.stderr).returncode
    except FileNotFoundError:
        raise SystemExit("找不到 douyin-interact-bridge-cli，请先安装并完成登录授权。")
    if status:
        raise SystemExit(status)
    sys.argv[1:] = tool_args
    skill = Path(__file__).resolve().parents[1]
    tool = skill / "assets/godot/tools/tool.py"
    if not tool.is_file():
        tool = skill.parents[1] / "cli/internal/godot/bundle/assets/tools/tool.py"
    runpy.run_path(str(tool), run_name="__main__")
