// Send one stationary touch, including a real touchEnd or touchCancel.
export async function fingertip(page) {
  const cdp = await page.context().newCDPSession(page);
  const dispatch = (type, pt) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: pt ? [{ x: pt[0], y: pt[1], id: 1 }] : [],
    });
  const down = (pt) => dispatch("touchStart", pt);
  const up = () => dispatch("touchEnd");
  return {
    down,
    up,
    move: (pt) => dispatch("touchMove", pt),
    cancel: () => dispatch("touchCancel"),
    async hold(pt, ms = 655) {
      await down(pt);
      await page.waitForTimeout(ms);
      await up();
    },
  };
}
