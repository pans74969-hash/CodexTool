"""Recognize Canvas 2D rendering sequences with measured native discrepancies."""

import re


GRADIENTS = {"createLinearGradient", "createRadialGradient", "createConicGradient"}
RGBA_ALPHA = re.compile(r"rgba\([^,]+,[^,]+,[^,]+,\s*(\d*\.?\d+|\d*\.?\d+%)\s*\)", re.I)


def regions(scan):
    """Keep named function calls and local renderer state separate."""
    spans = []
    for i, token in enumerate(scan.tokens):
        opening = i + 2
        if token.text != "function" or scan.at(opening) != "(":
            continue
        params_end = scan.pairs.get(opening, -1)
        body = params_end + 1
        if params_end >= opening and scan.at(body) == "{":
            end = scan.pairs.get(body)
            if end is not None:
                spans.append((scan.at(i + 1), scan.at(opening + 1), body + 1, end))
    return spans or [("", "", 0, len(scan.tokens))]


def arguments(scan, opening, end):
    starts = [opening + 1]
    i = opening + 1
    while i < end:
        if scan.at(i) == ",":
            starts.append(i + 1)
        i = scan.pairs.get(i, i) + 1 if scan.at(i) in ("(", "[", "{") else i + 1
    return starts


def set_style(scan, i):
    value = scan.tokens[i].text
    if value[:1] not in ('"', "'", "`"):
        return None
    color = value[1:-1].strip()
    rgba = RGBA_ALPHA.fullmatch(color)
    if rgba:
        alpha = rgba[1]
        limit = 100 if alpha.endswith("%") else 1
        return "translucent" if float(alpha.rstrip("%")) < limit else "opaque"
    if re.fullmatch(r"#[0-9a-f]{3}(?:[0-9a-f]{3})?", color, re.I):
        return "opaque"
    return None


def gradient_receivers(scan, begin, end):
    created = {}
    receivers = set()
    for i in range(begin, end):
        if scan.at(i) != ".":
            continue
        member = scan.at(i + 1)
        receiver = scan.at(i - 1)
        if member in GRADIENTS and scan.at(i - 2) == "=":
            created.setdefault(receiver, set()).add(scan.at(i - 3))
        elif member == "fillStyle" and scan.at(i + 2) == "=" and scan.at(i + 3) in created.get(receiver, ()):
            if scan.at(i + 4) == ";" and scan.at(i + 5) == receiver and scan.at(i + 7) == "fillRect":
                receivers.add(receiver)
    return created, receivers


def review(scan):
    functions = [
        (name, param, begin, end, *gradient_receivers(scan, begin, end))
        for name, param, begin, end in regions(scan)
    ]
    fills = {name for name, param, _, _, _, receivers in functions if param in receivers}
    for _, _, begin, end, gradients, _ in functions:
        composites = set()
        alpha_drawn = set()
        styles = {}
        for i in range(begin, end):
            token = scan.tokens[i]
            if token.kind != "name":
                continue
            receiver = token.text
            if receiver in fills and scan.at(i + 1) == "(" and scan.at(i + 2) in alpha_drawn:
                warn_gradient(scan, token)
            if scan.at(i + 1) != ".":
                continue
            member = scan.at(i + 2)
            operation = scan.at(i + 3)
            if member == "globalCompositeOperation" and operation == "=":
                if scan.at(i + 4)[1:-1] == "destination-in":
                    composites.add(receiver)
                else:
                    composites.discard(receiver)
            elif member == "drawImage" and operation == "(" and receiver in composites:
                opening = i + 3
                closing = scan.pairs.get(opening)
                if closing is None:
                    continue
                args = arguments(scan, opening, closing)
                if len(args) in (3, 5, 9):
                    x, y = args[5:7] if len(args) == 9 else args[1:3]
                    if any(scan.at(pos) != "0" or scan.at(pos + 1) not in (",", ")") for pos in (x, y)):
                        scan.issue(
                            "warning", "canvas2d.review-destination-in-bounds", token, "destination-in + drawImage",
                            "真机可能保留遮罩绘制矩形外的像素。用覆盖目标全尺寸的透明离屏遮罩，再按相同初始状态检查圆窗外区域。",
                        )
            elif member == "fillStyle" and operation == "=" and i + 4 < end:
                styles[receiver] = ("gradient" if scan.at(i + 4) in gradients.get(receiver, ())
                                    else set_style(scan, i + 4))
            elif member == "fillRect" and operation == "(":
                if styles.get(receiver) == "translucent":
                    alpha_drawn.add(receiver)
                elif styles.get(receiver) == "opaque":
                    alpha_drawn.discard(receiver)
                elif styles.get(receiver) == "gradient" and receiver in alpha_drawn:
                    warn_gradient(scan, token)


def warn_gradient(scan, token):
    scan.issue(
        "warning", "canvas2d.review-gradient-fill-opacity", token, "半透明 fillRect 后的渐变填充",
        "真机后续 CanvasGradient 可能沿用前一次纯色绘制的透明度。将需要不透明的渐变预绘到独立离屏画布并贴回，核对实际填色。",
    )
