// Three.js r160 白名单 API 自检用例：只用白名单里「原样可用」的写法，和白名单要求的改写（recipes.js）。
// 每条 { id, api, title, run(ctx) }：api 是白名单条目 id（references/threejs/threejs-r160.md），run 抛错算没通过。
// 这些写法在 Web 模拟器和抖音 iPhone 真机上都跑通了，改写游戏时照这里的用法写。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { PCDLoader } from 'three/addons/loaders/PCDLoader.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DragControls } from 'three/addons/controls/DragControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { useTextureLoader, utf8Encode, runChunked, createLabelSprite, createDragLook, distanceGain, shapesFromJSON, createFrameSequence } from './recipes.js';

const PNG_1X1_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const PNG_1X1 = 'data:image/png;base64,' + PNG_1X1_B64;

function decodeBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// 构造一个带 1×1 内嵌 PNG 贴图的最小合法 GLB 二进制，用于验证 GLTFLoader 的 Blob 贴图加载路径
function buildEmbeddedPngGLB() {
  const png = decodeBase64(PNG_1X1_B64);
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const posBytes = new Uint8Array(pos.buffer);
  const pngPad = (4 - (png.length % 4)) % 4;
  const binLen = posBytes.length + png.length + pngPad;
  const bin = new Uint8Array(binLen);
  bin.set(posBytes, 0);
  bin.set(png, posBytes.length);

  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ source: 0 }],
    images: [{ bufferView: 1, mimeType: 'image/png' }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.length, target: 34962 },
      { buffer: 0, byteOffset: posBytes.length, byteLength: png.length },
    ],
    buffers: [{ byteLength: binLen }],
  };
  const jsonStr = JSON.stringify(gltf);
  const jsonRaw = new Uint8Array(jsonStr.length);
  for (let i = 0; i < jsonStr.length; i++) jsonRaw[i] = jsonStr.charCodeAt(i);
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
  const jsonLen = jsonRaw.length + jsonPad;
  const totalLen = 12 + 8 + jsonLen + 8 + binLen;
  const out = new ArrayBuffer(totalLen);
  const dv = new DataView(out);
  const u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546c67, true); // "glTF"
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // "JSON"
  u8.set(jsonRaw, 20);
  for (let i = 0; i < jsonPad; i++) u8[20 + jsonRaw.length + i] = 0x20;
  const binOff = 20 + jsonLen;
  dv.setUint32(binOff, binLen, true);
  dv.setUint32(binOff + 4, 0x004e4942, true); // "BIN\0"
  u8.set(bin, binOff + 8);
  return out;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function scene(material) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 3);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material || new THREE.MeshBasicMaterial({ color: 0xff0000 }));
  s.add(mesh);
  return { scene: s, camera, mesh };
}

// 渲染到 16×16 的离屏目标（不开多重采样：samples 保持 0），读中心像素
function pixel(ctx, s, camera) {
  const { renderer } = ctx;
  const target = new THREE.WebGLRenderTarget(16, 16);
  renderer.setRenderTarget(target);
  renderer.render(s, camera);
  const out = new Uint8Array(4);
  renderer.readRenderTargetPixels(target, 8, 8, 1, 1, out);
  renderer.setRenderTarget(null);
  target.dispose();
  return out;
}

const lit = (px) => px[0] + px[1] + px[2] > 30;

let toneBuffer = null;
async function tone(ctx) {
  if (!toneBuffer) toneBuffer = await new THREE.AudioLoader().loadAsync(ctx.asset('tone.mp3'));
  return toneBuffer;
}

function composer(ctx, s, camera) {
  const c = new EffectComposer(ctx.renderer, new THREE.WebGLRenderTarget(64, 64));
  c.renderToScreen = false;
  c.addPass(new RenderPass(s, camera));
  return c;
}

export const cases = [
  // ---------------- 渲染器与场景 ----------------
  { id: 'renderer.create', api: 'core.renderer', title: 'WebGLRenderer', run(ctx) {
    const gl = ctx.renderer.getContext();
    assert(gl && typeof gl.drawArrays === 'function', '没有 WebGL 上下文');
    const ver = String(gl.getParameter(gl.VERSION) || '');
    if (/WebGL 2/i.test(ver)) {
      assert(ctx.renderer.capabilities.isWebGL2 === true, `宿主是 WebGL 2 但 capabilities.isWebGL2=false（ctor=${gl.constructor && gl.constructor.name}）`);
    }
    return ver;
  } },
  { id: 'renderer.render', api: 'core.scene-basics', title: '渲染到离屏目标并读像素', run(ctx) {
    const { scene: s, camera } = scene();
    const px = pixel(ctx, s, camera);
    assert(px[0] > 200 && px[1] < 60, `中心像素应为红色，实际 ${Array.from(px)}`);
  } },
  { id: 'renderer.pixel-ratio', api: 'core.pixel-ratio', title: '像素比封顶 2', run(ctx) {
    const { renderer } = ctx;
    const before = renderer.getPixelRatio();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const after = renderer.getPixelRatio();
    renderer.setPixelRatio(before);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    assert(after >= 1 && after <= 2, `像素比 ${after}`);
  } },
  { id: 'renderer.compile', api: 'core.compile-async', title: '同步 compile 预编译着色器（不用 compileAsync）', run(ctx) {
    const { scene: s, camera } = scene(new THREE.MeshPhongMaterial());
    ctx.renderer.compile(s, camera);
  } },
  { id: 'geometry.basic', api: 'core.scene-basics', title: '常用几何体', run(ctx) {
    const list = [new THREE.BoxGeometry(1, 1, 1), new THREE.SphereGeometry(1, 16, 8), new THREE.TorusKnotGeometry(1, 0.3, 32, 8),
      new THREE.CylinderGeometry(1, 1, 1, 12), new THREE.CapsuleGeometry(0.5, 1, 4, 8), new THREE.PlaneGeometry(1, 1, 4, 4)];
    for (const g of list) assert(g.attributes.position.count > 0, '几何体没有顶点');
    const { scene: s, camera } = scene();
    for (const g of list) s.add(new THREE.Mesh(g, new THREE.MeshNormalMaterial()));
    pixel(ctx, s, camera);
    return `${list.length} 种几何体`;
  } },
  { id: 'material.standard', api: 'core.scene-basics', title: 'MeshStandardMaterial + 平行光', run(ctx) {
    const { scene: s, camera } = scene(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    s.add(new THREE.AmbientLight(0xffffff, 0.5));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(0, 0, 5);
    s.add(light);
    assert(lit(pixel(ctx, s, camera)), '受光材质渲染出来是黑的');
  } },
  { id: 'material.alpha-test', api: 'core.alpha-to-coverage', title: '镂空贴图用 alphaTest（不用 alphaToCoverage）', async run(ctx) {
    const map = await new THREE.TextureLoader().loadAsync(ctx.asset('leaf.png'));
    const { scene: s, camera } = scene(new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, transparent: false }));
    pixel(ctx, s, camera);
  } },
  { id: 'light.shadow', api: 'core.scene-basics', title: '阴影贴图', run(ctx) {
    const { renderer } = ctx;
    const enabled = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = true;
    try {
      const { scene: s, camera, mesh } = scene(new THREE.MeshStandardMaterial({ color: 0xffffff }));
      mesh.receiveShadow = true;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial());
      box.position.z = 0.5;
      box.castShadow = true;
      s.add(box);
      const light = new THREE.DirectionalLight(0xffffff, 2);
      light.position.set(1, 1, 5);
      light.castShadow = true;
      light.shadow.mapSize.set(256, 256);
      s.add(light);
      pixel(ctx, s, camera);
      assert(light.shadow.map, '没有生成阴影贴图');
    } finally {
      renderer.shadowMap.enabled = enabled;
    }
  } },
  { id: 'mesh.instanced', api: 'core.scene-basics', title: 'InstancedMesh', run(ctx) {
    const { scene: s, camera } = scene();
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0x00ff00 }), 64);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 64; i++) mesh.setMatrixAt(i, m.makeTranslation((i % 8) / 8 - 0.5, Math.floor(i / 8) / 8 - 0.5, 1));
    mesh.instanceMatrix.needsUpdate = true;
    s.add(mesh);
    assert(lit(pixel(ctx, s, camera)), '实例化网格没有画出来');
  } },
  { id: 'mesh.batched', api: 'core.scene-basics', title: 'BatchedMesh（r160 写法：addGeometry 返回的 id 直接 setMatrixAt）', run(ctx) {
    const { scene: s, camera } = scene();
    const batched = new THREE.BatchedMesh(4, 512, 1024, new THREE.MeshBasicMaterial({ color: 0x00ffff }));
    const id = batched.addGeometry(new THREE.BoxGeometry(0.5, 0.5, 0.5));
    batched.setMatrixAt(id, new THREE.Matrix4().makeTranslation(0, 0, 1));
    s.add(batched);
    assert(lit(pixel(ctx, s, camera)), 'BatchedMesh 没有画出来');
  } },
  { id: 'anim.mixer', api: 'core.scene-basics', title: 'AnimationMixer', run() {
    const object = new THREE.Object3D();
    const track = new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 1, 0, 0]);
    const mixer = new THREE.AnimationMixer(object);
    mixer.clipAction(new THREE.AnimationClip('move', 1, [track])).play();
    mixer.update(0.5);
    assert(Math.abs(object.position.x - 0.5) < 0.01, `位置应为 0.5，实际 ${object.position.x}`);
  } },
  { id: 'raycast.hit', api: 'core.scene-basics', title: 'Raycaster 拾取', run() {
    const { scene: s, camera, mesh } = scene();
    s.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), camera);
    assert(ray.intersectObject(mesh).length > 0, '射线没有命中');
  } },
  { id: 'texture.canvas', api: 'core.scene-basics', title: 'CanvasTexture', run(ctx) {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d');
    g.fillStyle = '#00ff00';
    g.fillRect(0, 0, 16, 16);
    const map = new THREE.CanvasTexture(c);
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    const { scene: s, camera } = scene(new THREE.MeshBasicMaterial({ map }));
    const px = pixel(ctx, s, camera);
    assert(px[1] > 150, `CanvasTexture 应为绿色，实际 ${Array.from(px)}`);
  } },
  { id: 'texture.data-float', api: 'core.float-targets', title: '浮点数据贴图用 NearestFilter', run(ctx) {
    const data = new Float32Array(4 * 4 * 4).fill(1);
    const map = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat, THREE.FloatType);
    map.minFilter = map.magFilter = THREE.NearestFilter;
    map.needsUpdate = true;
    const { scene: s, camera } = scene(new THREE.MeshBasicMaterial({ map }));
    assert(lit(pixel(ctx, s, camera)), '浮点贴图采样为 0');
  } },
  { id: 'rt.half-float', api: 'core.float-targets', title: 'HalfFloat 渲染目标（不用 FloatType）', run(ctx) {
    const { renderer } = ctx;
    const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
    const { scene: s, camera } = scene();
    renderer.setRenderTarget(target);
    renderer.render(s, camera);
    renderer.setRenderTarget(null);
    target.dispose();
  } },
  { id: 'rt.depth-texture', api: 'core.scene-basics', title: 'DepthTexture', run(ctx) {
    const { renderer } = ctx;
    const { scene: s, camera } = scene();
    const target = new THREE.WebGLRenderTarget(16, 16);
    target.depthTexture = new THREE.DepthTexture(16, 16);
    renderer.setRenderTarget(target);
    renderer.render(s, camera);
    renderer.setRenderTarget(null);
    target.dispose();
  } },
  { id: 'env.pmrem', api: 'addon.environments', title: 'PMREMGenerator + RoomEnvironment', run(ctx) {
    const pmrem = new THREE.PMREMGenerator(ctx.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(ctx.renderer), 0.04).texture;
    assert(env, '没有生成环境贴图');
    const { scene: s, camera } = scene(new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.2 }));
    s.environment = env;
    pixel(ctx, s, camera);
    env.dispose();
    pmrem.dispose();
  } },

  // ---------------- 加载器（只读包内文件） ----------------
  { id: 'loader.texture-png', api: 'core.texture-loaders', title: 'TextureLoader 读 PNG', async run(ctx) {
    const map = await new THREE.TextureLoader().loadAsync(ctx.asset('tex.png'));
    assert(map.image && map.image.width === 64, `PNG 尺寸不对：${map.image && map.image.width}`);
  } },
  { id: 'loader.texture-jpg', api: 'core.texture-loaders', title: 'TextureLoader 读 JPG', async run(ctx) {
    const map = await new THREE.TextureLoader().loadAsync(ctx.asset('tex.jpg'));
    assert(map.image && map.image.width === 64, 'JPG 尺寸不对');
  } },
  { id: 'loader.texture-data-uri', api: 'core.data-uri-image', title: 'data: 图片', async run() {
    const map = await new THREE.TextureLoader().loadAsync(PNG_1X1);
    assert(map.image && map.image.width === 1, 'data: 图片没有加载');
  } },
  { id: 'loader.cube-texture', api: 'core.texture-loaders', title: 'CubeTextureLoader', async run(ctx) {
    const url = ctx.asset('tex.png');
    const cube = await new THREE.CubeTextureLoader().loadAsync([url, url, url, url, url, url]);
    assert(cube.images && cube.images.length === 6, '立方体贴图不完整');
  } },
  { id: 'loader.manager', api: 'core.texture-loaders', title: 'LoadingManager 进度', run(ctx) {
    return new Promise((resolve, reject) => {
      const manager = new THREE.LoadingManager(() => resolve(), undefined, (url) => reject(new Error('加载失败 ' + url)));
      new THREE.TextureLoader(manager).load(ctx.asset('tex.png'));
    });
  } },
  { id: 'loader.file-text', api: 'core.file-loader', title: 'FileLoader 读文本', async run(ctx) {
    const text = await new THREE.FileLoader().loadAsync(ctx.asset('data.txt'));
    assert(String(text).includes('three.js'), `内容不对：${text}`);
  } },
  { id: 'loader.file-json', api: 'core.file-loader', title: 'FileLoader 读 JSON', async run(ctx) {
    const data = await new THREE.FileLoader().setResponseType('json').loadAsync(ctx.asset('data.json'));
    assert(data && data.ok === true, 'JSON 不对');
  } },
  { id: 'loader.file-arraybuffer', api: 'core.file-loader', title: 'FileLoader 读二进制', async run(ctx) {
    const bytes = new Uint8Array(await new THREE.FileLoader().setResponseType('arraybuffer').loadAsync(ctx.asset('data.bin')));
    assert(bytes.length === 16 && bytes[15] === 15, '二进制不对');
  } },
  { id: 'loader.gltf', api: 'addon.gltf', title: 'GLTFLoader（贴图外置，只用 TextureLoader）', async run(ctx) {
    const loader = useTextureLoader(new GLTFLoader());
    const gltf = await loader.loadAsync(ctx.asset('card.gltf'));
    let mesh;
    gltf.scene.traverse((o) => { if (o.isMesh) mesh = o; });
    assert(mesh && mesh.material.map && mesh.material.map.image && mesh.material.map.image.width === 64, '外置贴图没有读出来');
  } },
  { id: 'loader.hdr', api: 'addon.hdr', title: 'RGBELoader 读 HDR（文件存成 .bin：平台处理包时会删掉 .hdr 文件）', async run(ctx) {
    const map = await new RGBELoader().loadAsync(ctx.asset('sky-hdr.bin'));
    assert(map.image && map.image.width === 32, 'HDR 尺寸不对');
  } },
  { id: 'loader.obj', api: 'addon.pure-loaders', title: 'OBJLoader + MTLLoader', async run(ctx) {
    const materials = await new MTLLoader().loadAsync(ctx.asset('cube.mtl'));
    materials.preload();
    const group = await new OBJLoader().setMaterials(materials).loadAsync(ctx.asset('cube.obj'));
    let count = 0;
    group.traverse((o) => { if (o.isMesh) count += o.geometry.attributes.position.count; });
    assert(count >= 36, `OBJ 顶点数 ${count}`);
  } },
  { id: 'loader.stl', api: 'addon.pure-loaders', title: 'STLLoader（文件存成 .txt）', async run(ctx) {
    const geometry = await new STLLoader().loadAsync(ctx.asset('tetra.stl.txt'));
    assert(geometry.attributes.position.count === 12, `STL 顶点数 ${geometry.attributes.position.count}`);
  } },
  { id: 'loader.ply', api: 'addon.pure-loaders', title: 'PLYLoader（文件存成 .txt）', async run(ctx) {
    const geometry = await new PLYLoader().loadAsync(ctx.asset('tri.ply.txt'));
    assert(geometry.attributes.position.count >= 3, 'PLY 没有顶点');
  } },
  { id: 'loader.pcd', api: 'addon.pure-loaders', title: 'PCDLoader（文件存成 .txt）', async run(ctx) {
    const points = await new PCDLoader().loadAsync(ctx.asset('points.pcd.txt'));
    assert(points.geometry.attributes.position.count === 4, 'PCD 点数不对');
  } },
  { id: 'loader.font', api: 'addon.pure-loaders', title: 'FontLoader + TextGeometry（r160 用 height）', async run(ctx) {
    const font = await new FontLoader().loadAsync(ctx.asset('font.typeface.json'));
    const geometry = new TextGeometry('A', { font, size: 1, height: 0.2 });
    assert(geometry.attributes.position.count > 0, 'TextGeometry 没有顶点');
  } },

  // ---------------- 声音 ----------------
  { id: 'audio.listener', api: 'core.audio-listener', title: 'AudioListener', run() {
    const camera = new THREE.PerspectiveCamera();
    camera.add(new THREE.AudioListener());
    camera.position.set(1, 2, 3);
    camera.updateMatrixWorld(true);
  } },
  { id: 'audio.loader', api: 'core.audio', title: 'AudioLoader 解码 MP3', async run(ctx) {
    const buffer = await tone(ctx);
    assert(buffer && buffer.duration > 0.1, '解码出的时长不对');
  } },
  { id: 'audio.play', api: 'core.audio', title: 'Audio 播放', async run(ctx) {
    const sound = new THREE.Audio(new THREE.AudioListener());
    sound.setBuffer(await tone(ctx));
    sound.setVolume(0.2);
    sound.play();
    await ctx.wait(50);
    sound.stop();
  } },
  { id: 'audio.analyser', api: 'core.audio', title: 'AudioAnalyser', async run(ctx) {
    const sound = new THREE.Audio(new THREE.AudioListener());
    sound.setBuffer(await tone(ctx));
    const analyser = new THREE.AudioAnalyser(sound, 32);
    assert(analyser.getFrequencyData().length === 16, '频谱长度不对');
  } },
  { id: 'recipe.distance-gain', api: 'core.positional-audio', title: '按距离调音量代替 PositionalAudio', async run(ctx) {
    const sound = new THREE.Audio(new THREE.AudioListener());
    sound.setBuffer(await tone(ctx));
    const near = distanceGain(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0));
    const far = distanceGain(new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 0, 0));
    sound.setVolume(far);
    assert(near === 1 && far < near && far > 0, `音量 ${near} / ${far}`);
  } },

  // ---------------- 输入 ----------------
  { id: 'addon.orbit-controls', api: 'addon.controls', title: 'OrbitControls（触摸拖动）', run(ctx) {
    const controls = new OrbitControls(new THREE.PerspectiveCamera(), ctx.canvas);
    controls.update();
    controls.dispose();
  } },
  { id: 'addon.drag-controls', api: 'addon.controls', title: 'DragControls', run(ctx) {
    const { camera, mesh } = scene();
    new DragControls([mesh], camera, ctx.canvas).dispose();
  } },
  { id: 'recipe.drag-look', api: 'addon.pointer-lock', title: '按住拖动转视角代替指针锁定', run(ctx) {
    const camera = new THREE.PerspectiveCamera();
    const look = createDragLook(camera);
    const detach = look.attach(ctx.canvas);
    look.start(100, 100);
    look.move(160, 120);
    look.end();
    detach();
    const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    assert(Math.abs(e.y) > 0.2 && Math.abs(e.x) > 0.05, `视角没有转：${e.x.toFixed(2)}, ${e.y.toFixed(2)}`);
  } },

  // ---------------- 后处理、物体、工具 ----------------
  { id: 'addon.composer', api: 'addon.postprocessing', title: 'EffectComposer + RenderPass', run(ctx) {
    const { scene: s, camera } = scene();
    const c = composer(ctx, s, camera);
    c.render();
    c.dispose();
  } },
  { id: 'addon.bloom', api: 'addon.postprocessing', title: 'UnrealBloomPass', run(ctx) {
    const { scene: s, camera } = scene();
    const c = composer(ctx, s, camera);
    const bloom = new UnrealBloomPass(new THREE.Vector2(64, 64), 1, 0.4, 0.85);
    c.addPass(bloom);
    c.render();
    bloom.dispose();
    c.dispose();
  } },
  { id: 'addon.output-pass', api: 'addon.postprocessing', title: 'FXAA + OutputPass', run(ctx) {
    const { scene: s, camera } = scene();
    const c = composer(ctx, s, camera);
    c.addPass(new ShaderPass(FXAAShader));
    c.addPass(new OutputPass());
    c.render();
    c.dispose();
  } },
  { id: 'addon.reflector', api: 'addon.objects', title: 'Reflector（multisample: 0）', run(ctx) {
    const { scene: s, camera } = scene();
    const mirror = new Reflector(new THREE.PlaneGeometry(2, 2), { textureWidth: 64, textureHeight: 64, color: 0x888888, multisample: 0 });
    mirror.position.y = -1;
    mirror.rotation.x = -Math.PI / 2;
    s.add(mirror);
    pixel(ctx, s, camera);
    mirror.dispose();
  } },
  { id: 'addon.sky', api: 'addon.pure-js', title: 'Sky', run(ctx) {
    const { scene: s, camera } = scene();
    const sky = new Sky();
    sky.scale.setScalar(50);
    sky.material.uniforms.sunPosition.value.set(0, 1, 0);
    s.add(sky);
    pixel(ctx, s, camera);
  } },
  { id: 'addon.merge-geometries', api: 'addon.pure-js', title: 'BufferGeometryUtils.mergeGeometries', run() {
    const merged = mergeGeometries([new THREE.BoxGeometry(), new THREE.BoxGeometry()]);
    assert(merged.attributes.position.count === 48, '合并后顶点数不对');
  } },
  { id: 'addon.line2', api: 'addon.pure-js', title: 'Line2 粗线', run(ctx) {
    const geometry = new LineGeometry();
    geometry.setPositions([-1, 0, 0, 1, 0, 0]);
    const material = new LineMaterial({ color: 0xffffff, linewidth: 4 });
    material.resolution.set(16, 16);
    const line = new Line2(geometry, material);
    line.computeLineDistances();
    const { scene: s, camera } = scene();
    s.add(line);
    pixel(ctx, s, camera);
  } },

  // ---------------- 白名单要求的改写 ----------------
  { id: 'recipe.sprite-label', api: 'addon.dom-renderers', title: 'Sprite 文字标签代替 CSS2DRenderer', run(ctx) {
    const s = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 1);
    const label = createLabelSprite('标签 Label', { background: '#2266ff', height: 1 });
    s.add(label);
    const px = pixel(ctx, s, camera);
    assert(px[2] > 150, `标签没有画出来：${Array.from(px)}`);
  } },
  { id: 'recipe.frame-sequence', api: 'core.video-texture', title: '序列帧贴图代替 VideoTexture', run(ctx) {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    ['#ff0000', '#00ff00', '#0000ff', '#ffffff'].forEach((color, i) => { g.fillStyle = color; g.fillRect((i % 2) * 16, Math.floor(i / 2) * 16, 16, 16); });
    const map = new THREE.CanvasTexture(c);
    map.minFilter = map.magFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    const frames = createFrameSequence(map, 2, 2);
    const { scene: s, camera } = scene(new THREE.MeshBasicMaterial({ map }));
    frames.setFrame(0);
    const first = pixel(ctx, s, camera);
    frames.setFrame(1);
    const second = pixel(ctx, s, camera);
    assert(first[0] > 200 && first[1] < 60 && second[1] > 200 && second[0] < 60, `换帧不对：${Array.from(first)} → ${Array.from(second)}`);
  } },
  { id: 'recipe.svg-shapes', api: 'addon.dom-parser-loaders', title: 'SVG 预转 JSON + ShapePath 代替 SVGLoader', async run(ctx) {
    const json = await new THREE.FileLoader().setResponseType('json').loadAsync(ctx.asset('shapes.json'));
    const shapes = shapesFromJSON(json);
    assert(shapes.length === 1 && shapes[0].shape.holes.length === 1, `形状 ${shapes.length}，孔 ${shapes[0] && shapes[0].shape.holes.length}`);
    const geometry = new THREE.ShapeGeometry(shapes[0].shape);
    assert(geometry.attributes.position.count > 0, 'ShapeGeometry 没有顶点');
  } },
  { id: 'recipe.utf8-encode', api: 'global.text-encoder', title: 'utf8Encode 代替 TextEncoder', run() {
    const bytes = utf8Encode('中a😀');
    assert(Array.from(bytes).join(',') === '228,184,173,97,240,159,152,128', `编码 ${Array.from(bytes)}`);
  } },
  { id: 'recipe.run-chunked', api: 'global.worker', title: '分帧计算代替 Worker', async run() {
    let sum = 0;
    const n = await runChunked(200000, (i) => { sum += i; });
    assert(n === 200000 && sum === 199999 * 200000 / 2, `分帧计算结果不对：${sum}`);
  } },
  { id: 'texture.canvas-srgb-large', api: 'core.scene-basics', title: '大尺寸 SRGB CanvasTexture 与 2MiB putImageData', run(ctx) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const g = c.getContext('2d');
    const img = g.createImageData(1024, 512);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = 220;
      img.data[i + 1] = 140;
      img.data[i + 2] = 60;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const { scene: s, camera } = scene(new THREE.MeshBasicMaterial({ map: tex }));
    const px = pixel(ctx, s, camera);
    tex.dispose();
    assert(px[0] > 150 && px[1] > 80, `大尺寸 CanvasTexture 采样异常：${Array.from(px)}`);
  } },

  // ---------------- 适配层垫片与平台烘焙/节流能力 ----------------
  { id: 'loader.glb-embedded', api: 'asset.glb-embedded-images', title: 'GLTFLoader 加载内嵌 PNG 贴图的 GLB（走 Blob 垫片）', async run() {
    const glb = buildEmbeddedPngGLB();
    const gltf = await new GLTFLoader().parseAsync(glb, '');
    let mesh = null;
    gltf.scene.traverse((o) => { if (o.isMesh) mesh = o; });
    assert(mesh && mesh.material && mesh.material.map && mesh.material.map.image, 'GLB 内嵌贴图未加载');
    assert(mesh.material.map.image.width === 1 && mesh.material.map.image.height === 1, `贴图尺寸不对：${mesh.material.map.image.width}x${mesh.material.map.image.height}`);
    mesh.material.map.dispose();
    mesh.material.dispose();
    mesh.geometry.dispose();
  } },
  { id: 'web.blob-url-image', api: 'global.blob-url', title: 'Blob + URL.createObjectURL 加载图片与回收', async run() {
    const blob = new Blob([decodeBase64(PNG_1X1_B64)], { type: 'image/png' });
    const url = URL.createObjectURL(blob);
    assert(typeof url === 'string' && url.length > 0, 'createObjectURL 返回空地址');
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Blob 图片加载失败'));
        el.src = url;
      });
      assert(img.width === 1 && img.height === 1, `Blob 图片尺寸不对：${img.width}x${img.height}`);
    } finally {
      URL.revokeObjectURL(url);
    }
  } },
  { id: 'web.dom-parser-svg', api: 'global.dom-parser', title: 'DOMParser 解析轻量 SVG/XML', run() {
    const doc = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g id="grp"><path d="M0 0 L10 10" fill="#ff0000" style="stroke:#00ff00"/></g></svg>',
      'image/svg+xml',
    );
    assert(doc && doc.documentElement && /svg/i.test(doc.documentElement.tagName), '未解析出 svg 根节点');
    assert(doc.documentElement.getAttribute('viewBox') === '0 0 10 10', 'viewBox 属性不对');
    const paths = doc.getElementsByTagName('path');
    assert(paths && paths.length === 1 && paths[0].getAttribute('d') === 'M0 0 L10 10', 'path 节点或属性不对');
  } },
  { id: 'web.text-encoder', api: 'global.text-encoder', title: 'TextEncoder / TextDecoder UTF-8 编解码', run() {
    const bytes = new TextEncoder().encode('中a😀');
    assert(Array.from(bytes).join(',') === '228,184,173,97,240,159,152,128', `编码不对：${Array.from(bytes)}`);
    const text = new TextDecoder().decode(bytes);
    assert(text === '中a😀', `解码不对：${text}`);
  } },
  { id: 'platform.baking', api: 'platform.baking', title: 'DouyinGamePlatform 烘焙工具（矩阵冻结、PMREM、离屏贴图缓存）', run(ctx) {
    const plat = (typeof dy !== 'undefined' && dy.platform) || (typeof PlatformManager !== 'undefined' && PlatformManager.platform) || null;
    assert(plat, '未挂载 dy.platform / PlatformManager');
    const group = new THREE.Group();
    const child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    group.add(child);
    const frozen = plat.freezeStaticHierarchy(group);
    assert(frozen && frozen.frozenCount >= 1 && child.matrixAutoUpdate === false, 'freezeStaticHierarchy 未冻结静态节点');
    const env1 = plat.bakeEnvMap(ctx.renderer, new RoomEnvironment(ctx.renderer), { key: 'selftest-env', PMREMGenerator: THREE.PMREMGenerator });
    const env2 = plat.bakeEnvMap(ctx.renderer, new RoomEnvironment(ctx.renderer), { key: 'selftest-env', PMREMGenerator: THREE.PMREMGenerator });
    assert(env1 && env1 === env2, 'bakeEnvMap 缓存未命中');
    env1.dispose();
    const entry1 = plat.bakeCanvasTexture('selftest-hud', 32, 32, (g) => { g.fillStyle = '#00ff00'; g.fillRect(0, 0, 32, 32); }, { CanvasTexture: THREE.CanvasTexture });
    const entry2 = plat.bakeCanvasTexture('selftest-hud', 32, 32, () => {}, { CanvasTexture: THREE.CanvasTexture });
    assert(entry1 && entry1.texture && entry1 === entry2, 'bakeCanvasTexture 缓存未命中');
    entry1.dispose();
    child.geometry.dispose();
    child.material.dispose();
  } },
  { id: 'platform.throttling', api: 'platform.throttling', title: 'DouyinGamePlatform 节流工具（createDirtyUpdater、throttle）', run() {
    const plat = (typeof dy !== 'undefined' && dy.platform) || (typeof PlatformManager !== 'undefined' && PlatformManager.platform) || null;
    assert(plat, '未挂载 dy.platform / PlatformManager');
    let dirtyRuns = 0;
    const updater = plat.createDirtyUpdater(() => { dirtyRuns++; }, 0);
    updater.update('score:10');
    updater.update('score:10');
    updater.update('score:20');
    updater.dispose();
    assert(dirtyRuns === 2, `createDirtyUpdater 应执行 2 次，实际 ${dirtyRuns}`);
    let throttleRuns = 0;
    const fn = plat.throttle(() => { throttleRuns++; }, 1000);
    fn();
    fn();
    fn.cancel();
    assert(throttleRuns === 1, `throttle 窗口内应执行 1 次，实际 ${throttleRuns}`);
  } },
];
