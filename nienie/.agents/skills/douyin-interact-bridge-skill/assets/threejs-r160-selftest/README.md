# Three.js r160 参考工程（API 自检）

互动内容里 Three.js 只能用 r160（three@0.160.1）。这个工程是照抄用的参考，也是白名单的自检：59 组用例覆盖白名单里能用的 API、适配层垫片（Blob/GLB 内嵌贴图、DOMParser、TextEncoder、烘焙与节流工具）以及要求的改写。

- `vendor/three/`：three@0.160.1 的 `build/three.module.js` 和用到的扩展（`examples/jsm/`）。新工程、转换的工程都从这里复制 Three.js 文件，importmap 指向本地路径，不引用外链（见 `index.html`）。
- `recipes.js`：白名单要求的改写，可以直接复制进互动内容：GLTFLoader 只用 TextureLoader、`utf8Encode`（代替 TextEncoder）、`runChunked`（分帧计算，代替 Worker）、`createLabelSprite`（代替 CSS2DRenderer）、`createDragLook`（代替指针锁定）、`distanceGain`（代替 PositionalAudio）、`shapesFromJSON`（SVG 预转 JSON，代替 SVGLoader）、`createFrameSequence`（序列帧，代替 VideoTexture）。
- `cases.js`：每组 API 跑通的用法，每条带白名单条目 id（`references/threejs/threejs-r160.md`）。
- `main.js`：按顺序跑用例，结果画在画面上，同时打日志 `[three-selftest] {...}`，挂在 `window.__threeSelftest` 上。首屏在帧回调里画完第一帧后报就绪。
- `assets/`：用例素材。STL、PLY、PCD 存成 `.txt`，HDR 存成 `.bin`：平台处理包时会删掉这些扩展名的文件。

运行：

```bash
douyin-interact-bridge-cli check .
bash <skill>/scripts/web-preview.sh selftest . --scene feed
bash <skill>/scripts/web-preview.sh selftest . --scene detail
douyin-interact-bridge-cli pack .
```

模拟器用的是浏览器，比真机多了 Worker、Blob 地址等能力，所以这里只放真机也能跑的写法。要把新写法写进白名单，先在这里加用例，按 `skills/scripts/three-device/README.md` 在真机上跑通。
