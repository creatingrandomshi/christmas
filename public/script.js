const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = x => Math.min(1, Math.max(0, x));
const backOut = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

// Quality is selected per device, then adjusted gently if the phone struggles.
const isMobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 768;
const deviceMemory = navigator.deviceMemory || 8;
const cpuCores = navigator.hardwareConcurrency || 8;
const isLowEnd = isMobile && (deviceMemory <= 4 || cpuCores <= 4);
const maxPixelRatio = Math.min(window.devicePixelRatio || 1, isLowEnd ? 1.8 : 2.5);
const minPixelRatio = Math.min(maxPixelRatio, isLowEnd ? 1.15 : isMobile ? 1.5 : 1.5);
let activePixelRatio = maxPixelRatio;

const renderer = new T.WebGLRenderer({
  antialias: !isLowEnd,
  powerPreference: 'high-performance',
  stencil: false
});
renderer.setPixelRatio(activePixelRatio);
renderer.outputEncoding = T.sRGBEncoding;
renderer.shadowMap.enabled = !isLowEnd;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const textureAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
const scene = new T.Scene();
scene.fog = new T.Fog(0x172452, 35, 75);
const camera = new T.PerspectiveCamera(45, 1, 0.1, 200);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return new T.CanvasTexture(c);
}
scene.background = canvasTex(4, 512, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, '#050920'); s.addColorStop(.55, '#131f4d'); s.addColorStop(.8, '#3b3f78');
  g.fillStyle = s; g.fillRect(0, 0, w, h);
});
const dot = canvasTex(64, 64, g => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(.3, '#fff9'); r.addColorStop(1, '#fff0');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
});

const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .7, ...o });
const lit = color => new T.MeshBasicMaterial({ color });
function mesh(geo, material, x = 0, y = 0, z = 0, parent = scene) {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = !isMobile;
  parent.add(m);
  return m;
}
const ball = (r, m, x, y, z, p) => mesh(new T.SphereGeometry(r, 16, 12), m, x, y, z, p);
const box = (w, h, d, m, x, y, z, p) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z, p);
const cone = (r, h, m, x, y, z, p, s = 12) => mesh(new T.ConeGeometry(r, h, s), m, x, y, z, p);

// Lights
scene.add(new T.HemisphereLight(0x8fa8ff, 0x27304f, .65));
const moonLight = new T.DirectionalLight(0xcfdcff, .9);
moonLight.position.set(10, 18, 8);
moonLight.castShadow = !isLowEnd;
Object.assign(moonLight.shadow.camera, { left: -15, right: 15, top: 18, bottom: -8 });
moonLight.shadow.mapSize.set(isMobile ? (isLowEnd ? 512 : 1024) : 2048, isMobile ? (isLowEnd ? 512 : 1024) : 2048);
scene.add(moonLight);
const warm = new T.PointLight(0xffb35c, 1.4, 18);
warm.position.set(0, 4, 4);
scene.add(warm);

// Moon: painted maria and craters, plus a soft halo
const moonTex = canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#e9e4d4'; g.fillRect(0, 0, w, h);
  const blot = (x, y, r, c) => {
    const k = g.createRadialGradient(x, y, 0, x, y, r);
    k.addColorStop(0, c); k.addColorStop(1, 'transparent');
    g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 45; i++) blot(rand(0, w), rand(80, 430), rand(30, 110), '#77798066');
  for (let i = 0; i < 420; i++) {
    const x = rand(0, w), y = rand(0, h), r = Math.random() ** 3 * 24 + 2;
    blot(x, y, r, '#55586377');
    g.strokeStyle = '#fffdf288'; g.lineWidth = r / 7;
    g.beginPath(); g.arc(x, y, r * .75, 0, 4); g.stroke();
  }
});
const moon = ball(2.3, new T.MeshStandardMaterial({ map: moonTex, bumpMap: moonTex, bumpScale: .12,
  emissive: 0xfff4d8, emissiveMap: moonTex, emissiveIntensity: .55, fog: false }), 10, 14.5, -20);
const sprite = (color, size, opacity, parent) => {
  const s = new T.Sprite(new T.SpriteMaterial({ map: dot, color, opacity, transparent: true,
    blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size); parent.add(s); return s;
};
sprite(0xbfd0ff, 13, .4, moon);

function cloudOfPoints(n, size, color, place) {
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set(place(i), i * 3);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(p, 3));
  const points = new T.Points(g, new T.PointsMaterial({ map: dot, size, color, transparent: true, depthWrite: false }));
  points.frustumCulled = false;
  scene.add(points);
  return points;
}
cloudOfPoints(900, .35, 0xffffff, () => [rand(-60, 60), rand(3, 45), rand(-45, -38)]);
const snow = cloudOfPoints(1400, .09, 0x8fa0c4, () => [rand(-22, 22), rand(0, 22), rand(-18, 16)]);

snow.material.opacity = .6;

// Snowfield, forest and cabins
const ground = new T.PlaneGeometry(140, 90, 140, 90);
ground.rotateX(-Math.PI / 2);
const gp = ground.attributes.position;
for (let i = 0; i < gp.count; i++) {
  const x = gp.getX(i), z = gp.getZ(i), d = clamp((Math.hypot(x, z) - 6) / 10);
  gp.setY(i, d * (Math.sin(x * .23) + Math.cos(z * .31) + .6) * .7);
}
ground.computeVertexNormals();
mesh(ground, mat(0xaebfe6, { roughness: .95 })).receiveShadow = true;
// Background pines: drooping, jagged, snow-laden tiers
function tierGeo(spikes) {
  const g = new T.ConeGeometry(1, 1, 72, 5, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = .5 - y;
    const w = Math.sin(Math.atan2(z, x) * spikes), k = 1 + .24 * t * w;
    p.setXYZ(i, x * k, y - t * t * .2 * (1 + w), z * k);
  }
  g.computeVertexNormals();
  return g;
}
const dummy = new T.Object3D(), tint = new T.Color();
const forest = (geo, color) => {
  const m = new T.InstancedMesh(geo, mat(color, { side: T.DoubleSide, flatShading: true }), 640);
  scene.add(m); return m;
};
const leaves = forest(tierGeo(13), 0xffffff), caps = forest(tierGeo(11), 0xdce8ff);
for (let i = 0; i < 80; i++) {
  const x = rand(-38, 38), z = rand(-30, -10), h = rand(2.6, 5.5);
  mesh(new T.CylinderGeometry(.1, .18, h * .4, 8), mat(0x3b261c), x, h * .2, z);
  for (let k = 0; k < 8; k++) {
    const u = k / 8, r = h * .34 * (1 - u) + .15, y = h * (.3 + u * .8);
    dummy.position.set(x, y, z);
    dummy.rotation.y = rand(0, 6);
    dummy.scale.set(r, h * .2, r);
    dummy.updateMatrix();
    leaves.setMatrixAt(i * 8 + k, dummy.matrix);
    leaves.setColorAt(i * 8 + k, tint.setHSL(rand(.42, .48), .45, rand(.14, .23)));
    dummy.position.y = y + h * .045;
    dummy.scale.set(r * .68, h * .13, r * .68);
    dummy.updateMatrix();
    caps.setMatrixAt(i * 8 + k, dummy.matrix);
  }
}
for (const x of [-12, -8.5, 9, 13]) {
  box(2.2, 1.6, 1.8, mat(0x6e3b34), x, 1.3, -7);
  for (let y = .65; y < 2; y += .27) box(2.26, .05, 1.86, mat(0x4d2723), x, y, -7);
  const roof = cone(1.9, 1.3, mat(0xe4eeff), x, 2.75, -7, scene, 4);
  roof.rotation.y = Math.PI / 4;
  box(.3, .9, .3, mat(0x7a4a40), x + .6, 3, -7);
  box(.42, .85, .05, mat(0x2d1a14), x, .95, -6.07);
  for (const dx of [-.68, .68]) {
    box(.48, .52, .04, mat(0x2d1a14), x + dx, 1.45, -6.09);
    box(.38, .42, .05, lit(0xffbd62), x + dx, 1.45, -6.07);
    box(.04, .42, .06, mat(0x2d1a14), x + dx, 1.45, -6.06);
  }
}

// Tree: every branch sprouts from the trunk, bottom first
const tree = new T.Group(); scene.add(tree);
const trunkGeo = new T.CylinderGeometry(.08, .5, 10, 12).translate(0, 5, 0);
const trunk = mesh(trunkGeo, mat(0x4a2c1d), 0, 0, 0, tree);
const needleGeo = new T.ConeGeometry(.016, .34, 3).translate(0, .18, 0);
const needleMat = mat(0xffffff);
function branchTemplate() {
  const n = 650, m = new T.InstancedMesh(needleGeo, needleMat, n), o = new T.Object3D(), c = new T.Color();
  for (let i = 0; i < n; i++) {
    const u = i / n;
    o.position.set(u, Math.sin(u * 3) * .1 - u * .12 + rand(-.03, .03), rand(-1, 1) * (1 - u) * .2);
    o.rotation.set(rand(-1.6, 1.6), 0, rand(-2, -.5));
    o.scale.setScalar(rand(.5, .9));
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, c.setHSL(rand(.36, .41), .36, u > .85 && Math.random() < .4 ? .75 : rand(.09, .22)));
  }
  m.castShadow = !isMobile;
  return m;
}
const templates = [branchTemplate(), branchTemplate(), branchTemplate()];
const grow = [], twinkle = [];
const colors = [0xffc978, 0xffd9a0, 0xffb860];
const shiny = [0x7a0b14, 0xb8893a, 0xb9bec6, 0xd8c7a3].map(c => mat(c, { metalness: .85, roughness: .2 }));
for (let tier = 0; tier < 17; tier++) {
  const h = tier / 16, y = 1.2 + h * 8.6, len = 4 * (1 - h) + .65;
  const count = Math.round(14 - h * 7);
  for (let i = 0; i < count; i++) {
    const b = new T.Group();
    b.position.set(0, y + rand(-.2, .2), 0);
    b.rotation.set(0, (i / count) * Math.PI * 2 + tier * .7, rand(-.08, .12), 'YZX');
    const l = len * rand(.85, 1.1);
    const needles = pick(templates).clone();
    needles.scale.set(1, 1.15, 1.6 / Math.sqrt(l));
    b.add(needles);
    tree.add(b);
    const delay = 1 + h * 5 + i * .03;
    grow.push({ o: b, delay, size: l, time: 1.4 });
    const deco = (obj, at) => {
      obj.position.set(at, -.18, rand(-.08, .08));
      obj.scale.setScalar(1 / l);
      b.add(obj);
      return obj;
    };
    if (i % 2 === 0) deco(new T.Mesh(new T.SphereGeometry(.2, 20, 16), pick(shiny)), rand(.75, .95));
    for (let k = 0; k < 2; k++) {
      const bulb = deco(new T.Mesh(new T.SphereGeometry(.038, 8, 6), lit(pick(colors))), rand(.45, 1));
      bulb.position.y = .06;
      twinkle.push({ o: bulb, base: bulb.material.color.clone(), phase: rand(0, 6), speed: rand(1.5, 4) });
    }
  }
}
const spiral = new T.CatmullRomCurve3(Array.from({ length: 200 }, (_, i) => {
  const u = i / 199, a = u * Math.PI * 11, r = 4.3 * (1 - u) + .65;
  return V(Math.cos(a) * r, 1.3 + u * 8.4, Math.sin(a) * r);
}));
const garland = mesh(new T.TubeGeometry(spiral, 700, .05, 6),
  mat(0xffd36b, { metalness: .8, roughness: .3, emissive: 0x5a3a00 }), 0, 0, 0, tree);

const starShape = new T.Shape();
for (let i = 0; i < 10; i++) {
  const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? .3 : .75;
  starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
}
const star = mesh(new T.ExtrudeGeometry(starShape, { depth: .2, bevelSize: .05, bevelThickness: .05 }),
  lit(0xffe08a), 0, 10.6, -.1, tree);
sprite(0xffb640, 3.5, .7, star);
grow.push({ o: star, delay: 7, size: 1, time: 1 });

// Textures, reflections and extra detail
function noise(base, specks, rx, ry, len = 2) {
  const t = canvasTex(256, 256, g => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3500; i++) { g.fillStyle = pick(specks); g.fillRect(rand(0, 256), rand(0, 256), 2, rand(1, len)); }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = textureAnisotropy;
  return t;
}
const snowTex = noise('#e8eeff', ['#fff', '#cdd8f5', '#dbe4fa'], 40, 26);
scene.traverse(o => {
  if (o.geometry === ground) Object.assign(o.material, { map: snowTex, bumpMap: snowTex, bumpScale: .08 });
});
const bark = noise('#b9a18c', ['#5a4030', '#e0cbb0', '#7a5c46'], 3, 6, 14);
Object.assign(trunk.material, { map: bark, bumpMap: bark, bumpScale: .1 });
const pmrem = new T.PMREMGenerator(renderer), room = new T.Scene();
room.background = new T.Color(0x26346a);
[[0xfff2d0, 5, 8, 5], [0xffa552, -8, 2, 3], [0x8fb8ff, 3, 4, -8], [0xffffff, -3, 9, 0]].forEach(([c, x, y, z]) => ball(2, lit(c), x, y, z, room));
const env = pmrem.fromScene(room).texture;
shiny.forEach(m => { m.envMap = env; m.envMapIntensity = 1.3; });
const aurora = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u; uniform float t;
    void main(){ float w=.45+.13*sin(u.x*11.+t*.3)+.08*sin(u.x*27.-t*.5);
      float a=smoothstep(w-.06,w,u.y)*(1.-smoothstep(w,w+.45,u.y))*(.6+.4*sin(u.x*90.+sin(u.x*13.+t)*4.));
      a*=smoothstep(0.,.2,u.x)*smoothstep(1.,.8,u.x);
      gl_FragColor=vec4(mix(vec3(.1,.9,.55),vec3(.35,.3,.9),u.y),a*.14); }` });
mesh(new T.PlaneGeometry(100, 24), aurora, 0, 19, -43);

// Named, locked presents in a ring around the tree
const groundY = (x, z) => clamp((Math.hypot(x, z) - 6) / 10) * (Math.sin(x * .23) + Math.cos(z * .31) + .6) * .7;
const friends = [['Dipu', '#141416', 0xb8893a], ['Ayan', '#0f3d2a', 0xb8893a], ['Zishan', '#3d1d63', 0xc9ccd4],
  ['Harshu', '#6e0a1f', 0xd8c7a3], ['Tanu', '#b85c80', 0xe8e0d0], ['Angad', '#0b1740', 0xc9ccd4], ['Kebin', '#1b4796', 0xd8c7a3],
  ['Priyanshu', '#3f9e98', 0xe8e0d0], ['Cumran', '#0d8fa8', 0xc9ccd4], ['Tinu', '#8fc3e3', 0x9a7430]];
// damask-embossed paper with creases and grain
function paper(color) {
  const t = noise(color, ['#ffffff0c', '#00000018'], 1, 1), g = t.image.getContext('2d');
  g.strokeStyle = '#e9cf8c40'; g.lineWidth = 1.5;
  for (let y = 0; y <= 256; y += 64) for (let x = 0; x <= 256; x += 64) {
    for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(x, y, 22, 6, k * Math.PI / 4, 0, 7); g.stroke(); }
    g.beginPath(); g.moveTo(x + 32, y + 18); g.lineTo(x + 44, y + 32); g.lineTo(x + 32, y + 46); g.lineTo(x + 20, y + 32); g.closePath(); g.stroke();
  }
  for (let i = 0; i < 14; i++) { g.strokeStyle = i % 2 ? '#ffffff14' : '#00000022'; g.beginPath();
    g.moveTo(rand(0, 256), rand(0, 256)); g.lineTo(rand(0, 256), rand(0, 256)); g.stroke(); }
  return t;
}
function rounded(w, h, d, r = .05) {
  const geo = new T.BoxGeometry(w, h, d, 12, 12, 12), p = geo.attributes.position, n = geo.attributes.normal;
  const half = V(w / 2 - r, h / 2 - r, d / 2 - r), v = V(0, 0, 0), c = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); c.copy(v).clamp(half.clone().negate(), half);
    v.sub(c).normalize(); n.setXYZ(i, v.x, v.y, v.z);
    c.addScaledVector(v, r); p.setXYZ(i, c.x, c.y, c.z);
  }
  return geo;
}
function tag(name) {
  const t = canvasTex(512, 192, g => {
    g.fillStyle = '#b79a72'; g.fillRect(0, 0, 512, 192);
    for (let i = 0; i < 2500; i++) { g.fillStyle = pick(['#00000018', '#ffffff18']); g.fillRect(rand(0, 512), rand(0, 192), rand(2, 9), 1); }
    g.strokeStyle = '#4a3418'; g.lineWidth = 3; g.strokeRect(16, 16, 480, 160);
    g.fillStyle = '#1d1006'; g.font = 'italic bold 88px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, 256, 100, 430);
  });
  t.anisotropy = textureAnisotropy;
  return new T.MeshStandardMaterial({ map: t, roughness: .9, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .25 });
}
let spin = 0;
const gifts = friends.map(([name, color, trim], i) => {
  const g = new T.Group(), lid = new T.Group(), s = 1.25, h = s * rand(.62, .9), map = paper(color);
  const wrap = new T.MeshPhysicalMaterial({ map, bumpMap: map, bumpScale: .025, roughness: .42, metalness: .15,
    clearcoat: .5, clearcoatRoughness: .35, envMap: env, envMapIntensity: .5 });
  const silk = new T.MeshPhysicalMaterial({ color: trim, roughness: .3, metalness: .55, clearcoat: .6, envMap: env });
  mesh(rounded(s, h, s), wrap, 0, h / 2, 0, g).receiveShadow = true;
  box(s + .012, h - .08, .15, silk, 0, h / 2, 0, g);
  box(.15, h - .08, s + .012, silk, 0, h / 2, 0, g);
  const lidY = h + .06; lid.position.y = lidY; g.add(lid);
  mesh(rounded(s + .1, .22, s + .1), wrap, 0, 0, 0, lid);
  box(s + .114, .2, .15, silk, 0, .016, 0, lid);
  box(.15, .2, s + .114, silk, 0, .018, 0, lid);
  for (let k = 0; k < 8; k++) {
    const loop = new T.Group(); loop.rotation.y = k * Math.PI / 4 + rand(-.15, .15); lid.add(loop);
    const l = mesh(new T.TorusGeometry(.15, .045, 8, 24), silk, .14, .17 + (k % 2) * .05, 0, loop);
    l.rotation.set(Math.PI / 2 - .5, 0, 0); l.scale.set(1, .55, 1.6);
  }
  ball(.07, silk, 0, .23, 0, lid);
  const card = mesh(new T.PlaneGeometry(1.05, .4), tag(name), .06, h * .5, s / 2 + .09, g);
  card.rotation.set(-.08, 0, rand(-.07, .07));
  g.userData.index = i;
  g.position.y = 20;
  scene.add(g);
  return { name, g, lid, lidY, open: 0, delay: 7 + i * .3, v: 0, from: rand(4, 7) };
});

// Santa, sleigh and reindeer (they face +x)
const santa = new T.Group(); scene.add(santa);
const red = mat(0xc4152a, { roughness: .55 }), fur = mat(0xf1eee8, { roughness: 1 }),
  hide = mat(0x8b5a33), pale = mat(0xd9bd97), dark = mat(0x1c1210, { roughness: .35 }),
  horn = mat(0xcdae7c), gold = shiny[1], skin = mat(0xedae8e);
const oval = (sx, sy, sz, m, x, y, z, p) => { const o = ball(1, m, x, y, z, p); o.scale.set(sx, sy, sz); return o; };
function limb(a, b, r1, r2, m, p) {
  const d = b.clone().sub(a);
  const o = mesh(new T.CylinderGeometry(r2, r1, d.length(), 10), m, 0, 0, 0, p);
  o.position.copy(a).addScaledVector(d, .5);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  ball(r2, m, b.x, b.y, b.z, p);
  return o;
}
const tube = (pts, r, m, p) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a => V(...a))), 48, r, 8), m, 0, 0, 0, p);
const ring = (R, r, m, x, y, z, p) => { const o = mesh(new T.TorusGeometry(R, r, 10, 32), m, x, y, z, p); o.rotation.x = Math.PI / 2; return o; };

const side = new T.Shape();
side.moveTo(-1.35, 1);
side.bezierCurveTo(-1.9, 1.35, -1.75, -.35, -.8, -.35);
side.lineTo(.8, -.35);
side.bezierCurveTo(1.6, -.35, 1.75, .35, 1.55, .75);
side.bezierCurveTo(1.25, .25, .8, .2, .2, .2);
side.bezierCurveTo(-.6, .2, -.9, .45, -1.35, 1);
mesh(new T.ExtrudeGeometry(side, { depth: 1.2, curveSegments: 32, bevelSize: .06, bevelThickness: .06 }), red, 0, 0, -.6, santa);
for (const z of [-.7, .7]) {
  tube([[-1.35, 1.02, z], [-.75, .4, z], [.2, .22, z], [1.1, .3, z], [1.55, .77, z]], .045, gold, santa);
  tube([[-1.5, -.7, z], [0, -.78, z], [1.4, -.7, z], [1.95, -.3, z], [1.65, -.05, z], [1.5, -.28, z]], .06, gold, santa);
  for (const x of [-.8, .7]) limb(V(x, -.76, z), V(x, -.3, z), .04, .04, gold, santa);
  tube([[-.9, -.1, z], [-.3, .08, z], [.1, -.1, z], [.6, .05, z], [1.1, -.02, z]], .02, gold, santa);
}
oval(.55, .65, .55, mat(0x75532f), -1.05, .85, 0, santa);
ring(.2, .045, gold, -1.05, 1.42, 0, santa);
[[-1.3, 1.55, .15, 0x1f7a52], [-.95, 1.6, -.15, 0x2456a6]].forEach(([x, y, z, c]) => {
  box(.3, .3, .3, mat(c), x, y, z, santa).rotation.set(.4, .6, .3);
});
oval(.46, .55, .48, red, -.15, .7, 0, santa);
ring(.44, .07, dark, -.15, .55, 0, santa);
box(.08, .18, .22, gold, .31, .55, 0, santa);
for (const y of [.75, .93]) ball(.045, gold, .3, y, 0, santa);
oval(.25, .27, .25, skin, -.08, 1.38, 0, santa);
ball(.065, mat(0xe58a78), .18, 1.38, 0, santa);
for (const z of [-.09, .09]) {
  ball(.032, dark, .14, 1.46, z, santa);
  oval(.04, .025, .08, fur, .14, 1.52, z, santa);
  oval(.06, .045, .13, fur, .16, 1.3, z, santa).rotation.x = z * 3;
}
for (let i = 0; i < 90; i++) {
  const a = rand(-1.5, 1.5), d = Math.random();
  ball(rand(.05, .09), fur, -.08 + Math.cos(a) * .24 * (1 - d * .3), 1.27 - d * .38, Math.sin(a) * .25 * (1 - d * .6), santa);
}
ring(.23, .07, fur, -.1, 1.57, 0, santa);
limb(V(-.1, 1.58, 0), V(-.25, 1.95, 0), .22, .11, red, santa);
limb(V(-.25, 1.95, 0), V(-.62, 1.86, 0), .11, .04, red, santa);
ball(.1, fur, -.65, 1.84, 0, santa);
for (const z of [-.44, .44]) {
  limb(V(-.15, 1.02, z * .9), V(.08, .72, z * 1.2), .15, .12, red, santa);
  limb(V(.08, .72, z * 1.2), V(.45, .78, z * .8), .12, .1, red, santa);
  ball(.11, fur, .44, .78, z * .8, santa);
  ball(.1, dark, .55, .79, z * .78, santa);
}
santa.add(new T.PointLight(0xffc88a, 1.3, 9));

const deer = [];
[[2.8, -.65], [2.8, .65], [4.9, -.65], [4.9, .65], [7, 0]].forEach(([x, z], n) => {
  const d = new T.Group(), legs = [];
  d.position.set(x, 0, z);
  oval(.62, .34, .29, hide, 0, 0, 0, d);
  oval(.34, .38, .31, hide, .33, .04, 0, d);
  oval(.36, .35, .31, hide, -.36, .04, 0, d);
  oval(.45, .2, .25, pale, 0, -.17, 0, d);
  oval(.17, .2, .2, pale, -.66, .08, 0, d);
  limb(V(.45, .12, 0), V(.78, .66, 0), .21, .12, hide, d);
  oval(.12, .28, .13, pale, .68, .34, 0, d).rotation.z = -.55;
  oval(.23, .18, .17, hide, .86, .74, 0, d);
  limb(V(.92, .72, 0), V(1.18, .62, 0), .13, .08, hide, d);
  oval(.09, .07, .09, pale, 1.14, .59, 0, d);
  ball(n === 4 ? .1 : .065, n === 4 ? lit(0xff1a1a) : dark, 1.25, .64, 0, d);
  if (n === 4) sprite(0xff2020, 1.1, .8, d).position.set(1.27, .64, 0);
  for (const k of [-1, 1]) {
    ball(.035, dark, .98, .8, k * .14, d);
    ball(.011, lit(0xffffff), 1.01, .815, k * .162, d);
    oval(.06, .16, .04, hide, .74, .93, k * .2, d).rotation.x = k * .8;
    tube([[.82, .88, k * .08], [.68, 1.2, k * .22], [.7, 1.48, k * .34], [.92, 1.66, k * .36]], .033, horn, d);
    tube([[.74, 1.06, k * .15], [.97, 1.22, k * .2], [1.03, 1.4, k * .22]], .025, horn, d);
    tube([[.68, 1.28, k * .26], [.45, 1.42, k * .34], [.4, 1.6, k * .36]], .025, horn, d);
    for (const front of [1, -1]) {
      const hip = new T.Group(), knee = new T.Group();
      hip.position.set(front * .38, -.1, k * .19);
      knee.position.set(.03 * front, -.4, 0);
      limb(V(0, 0, 0), knee.position, .12, .065, hide, hip);
      limb(V(0, 0, 0), V(0, -.38, 0), .06, .045, hide, knee);
      limb(V(0, -.36, 0), V(.03, -.46, 0), .065, .08, dark, knee);
      hip.add(knee); d.add(hip);
      legs.push({ hip, knee, front });
    }
  }
  const collar = ring(.19, .045, red, .6, .39, 0, d);
  collar.rotation.set(Math.PI / 2, -.55, 0);
  for (const k of [-1, 0, 1]) ball(.05, gold, .77 - Math.abs(k) * .08, .28, k * .14, d);
  oval(.3, .1, .31, red, -.02, .28, 0, d);
  ring(.3, .025, gold, -.02, .26, 0, d);
  santa.add(d);
  deer.push({ d, legs, n });
  tube([[.55, .8, z * .5], [x * .55, .05, z * .9], [x + .55, .4, z + .2]], .018, dark, santa);
});
santa.scale.setScalar(.82);
santa.visible = false;
const trail = cloudOfPoints(160, .24, 0xffd66b, () => [0, -99, 0]);

// Post-processing and controls
const composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(1, 1, {
  samples: isMobile ? 0 : 4,
  type: T.HalfFloatType,
  stencilBuffer: false
}));
composer.setPixelRatio(activePixelRatio);
composer.addPass(new T.RenderPass(scene, camera));
composer.addPass(new T.UnrealBloomPass(
  new T.Vector2(innerWidth, innerHeight), isLowEnd ? .32 : .45, .4, .86
));
let yaw = 0, dist = 25, dragX = null;
const el = renderer.domElement;
el.onpointerdown = e => { dragX = e.clientX; el.setPointerCapture(e.pointerId); };
el.onpointermove = e => { if (dragX !== null) { spin += (e.clientX - dragX) * .006; dragX = e.clientX; } };
const popup = document.getElementById('popup'), form = popup.querySelector('form'),
  input = form.querySelector('input'), picture = popup.querySelector('img'), message = popup.querySelector('output');
const greeting = document.getElementById('greeting');
let greetingShown = false;
const ray = new T.Raycaster();
let current = null, hovered = null, downX = 0, downY = 0;
function giftAt(e) {
  ray.setFromCamera(new T.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  let o = ray.intersectObjects(gifts.filter(p => p.g.visible).map(p => p.g), true)[0]?.object;
  while (o && o.userData.index === undefined) o = o.parent;
  return o ? gifts[o.userData.index] : null;
}
el.addEventListener('pointerdown', e => { downX = e.clientX; downY = e.clientY; });
// Touch devices have no hover state; avoid raycasting the gift models on every finger move.
if (!isMobile) {
  el.addEventListener('pointermove', e => {
    hovered = giftAt(e);
    el.style.cursor = hovered ? 'pointer' : 'grab';
  });
}
el.onpointercancel = () => dragX = null;
el.onpointerup = e => {
  dragX = null;
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return;
  current = giftAt(e);
  if (!current) return;
  popup.querySelector('h2').textContent = current.name;
  form.reset(); form.hidden = false; picture.hidden = true; picture.removeAttribute('src'); message.textContent = '';
  popup.showModal();
};
document.getElementById('close').onclick = () => popup.close();
function fail(text) {
  message.textContent = text;
  form.animate([{ transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'none' }], { duration: 120, iterations: 3 });
  input.select();
}
form.onsubmit = async e => {
  e.preventDefault();
  const gift = current, button = form.querySelector('button');
  button.disabled = true; message.textContent = 'Checking…';
  try {
    const res = await fetch('/api/open', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: gift.name.toLowerCase(), password: input.value }) });
    if (gift === current) {
      if (res.status === 401) fail(`Wrong password! This gift is only for ${gift.name}. Try again.`);
      else if (!res.ok) fail(`The gift server is unavailable (error ${res.status}).`);
      else {
        picture.src = 'data:image/jpeg;base64,' + (await res.json()).image;
        picture.hidden = false; form.hidden = true; message.textContent = ''; gift.open = 1;
      }
    }
  } catch { fail('Could not reach the gift server. Check your connection.'); }
  button.disabled = false;
};
function applyRenderScale(nextScale) {
  activePixelRatio = Math.max(minPixelRatio, Math.min(maxPixelRatio, nextScale));
  renderer.setPixelRatio(activePixelRatio);
  composer.setPixelRatio(activePixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
}

function resize() {
  const width = Math.max(1, innerWidth);
  const height = Math.max(1, innerHeight);
  const a = width / height;
  camera.aspect = a; camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  composer.setSize(width, height);
  dist = a < 1 ? Math.min(46, 26 / Math.sqrt(a)) : 25;
  moon.position.x = Math.min(11, a * 9);

}
addEventListener('resize', resize); resize();

const clock = new T.Clock();
const skip = matchMedia('(prefers-reduced-motion: reduce)').matches ? 11 : 0;
let time = skip, flown = 0, sparkIndex = 0;
addEventListener('keydown', e => {
  if (e.key.toLowerCase() !== 'r' || popup.open) return;
  time = 0; flown = 0;
  gifts.forEach(p => { p.g.position.y = 20; p.v = 0; p.open = 0; p.lid.position.y = p.lidY; p.lid.rotation.z = 0; });
  trail.geometry.attributes.position.array.fill(-99);
  greetingShown = false; greeting.classList.remove('show');
});

let qualityElapsed = 0, qualityFrames = 0, qualityCooldown = 0, fastFrameSeconds = 0;

function animate() {
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, .05);

  // Adjust resolution only after a sustained slowdown or sustained headroom.
  qualityElapsed += rawDt;
  qualityFrames++;
  qualityCooldown = Math.max(0, qualityCooldown - rawDt);
  if (qualityElapsed >= 2) {
    const averageFps = qualityFrames / qualityElapsed;
    if (qualityCooldown <= 0 && averageFps < 48 && activePixelRatio > minPixelRatio + .04) {
      applyRenderScale(activePixelRatio - .15);
      qualityCooldown = 5;
      fastFrameSeconds = 0;
    } else if (averageFps > 57) {
      fastFrameSeconds += qualityElapsed;
      if (qualityCooldown <= 0 && fastFrameSeconds >= 8 && activePixelRatio < maxPixelRatio - .04) {
        applyRenderScale(activePixelRatio + .1);
        qualityCooldown = 8;
        fastFrameSeconds = 0;
      }
    } else {
      fastFrameSeconds = 0;
    }
    qualityElapsed = 0;
    qualityFrames = 0;
  }
  time += dt;
  trunk.scale.set(1, Math.max(.001, clamp(time / 5)), 1);
  for (const g of grow) {
    const k = clamp((time - g.delay) / g.time);
    g.o.visible = k > 0;
    g.o.scale.setScalar(Math.max(.001, backOut(k) * g.size));
  }
  garland.geometry.setDrawRange(0, Math.floor(clamp((time - 5) / 3) * 700) * 36);
  star.rotation.y += dt * .8;
  for (const l of twinkle) l.o.material.color.copy(l.base).multiplyScalar(.7 + .7 * Math.sin(time * l.speed + l.phase));

  for (const p of gifts) {
    p.g.visible = time > p.delay;
    if (!p.g.visible) continue;
    if (p.g.position.y === 20) p.g.position.y = p.from;
    p.v -= 12 * dt;
    p.g.position.y += p.v * dt;
    if (p.g.position.y < p.rest) { p.g.position.y = p.rest; p.v = p.v < -1.5 ? -p.v * .35 : 0; }
    if (p.open) {
      p.lid.position.y += (p.lidY + 1.1 - p.lid.position.y) * dt * 5;
      p.lid.rotation.z += (.5 - p.lid.rotation.z) * dt * 5;
    }
    p.g.scale.setScalar(p === hovered ? 1.08 : 1);
  }
  aurora.uniforms.t.value = time;
  if (dragX === null && !hovered && !popup.open) spin += dt * .09;
  tree.rotation.y = spin;
  gifts.forEach((p, i) => {
    const q = spin + i / gifts.length * Math.PI * 2;
    p.g.position.x = Math.sin(q) * 6.1; p.g.position.z = Math.cos(q) * 6.1; p.g.rotation.y = q;
    p.rest = groundY(p.g.position.x, p.g.position.z);
  });

  santa.visible = time > 9;
  if (santa.visible) {
    flown += dt;
    const x = -28 + (flown * 5) % 56;
    santa.position.set(x, 12 + Math.sin(x * .2) * 1.2, -3);
    santa.rotation.z = Math.cos(x * .2) * .15;
    for (const r of deer) {
      r.d.position.y = Math.sin(time * 6 - r.n) * .12;
      for (const l of r.legs) {
        const p = time * 8 - r.n * .7 + (l.front > 0 ? 0 : 2.4);
        l.hip.rotation.z = Math.sin(p) * .65 + l.front * .25;
        l.knee.rotation.z = -l.front * (.5 + .5 * Math.cos(p));
      }
    }
  }
  const tp = trail.geometry.attributes.position;
  for (let i = 0; i < tp.count; i++) tp.setY(i, tp.getY(i) - dt * .6);
  if (santa.visible) for (let i = 0; i < 2; i++) {
    tp.setXYZ(sparkIndex++ % tp.count, santa.position.x - 1 + rand(-.3, .3), santa.position.y - .3 + rand(-.3, .3), -3);
  }
  tp.needsUpdate = true;

  const sp = snow.geometry.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    let y = sp.getY(i) - dt * (.8 + (i % 5) * .2);
    if (y < 0) y = 22;
    sp.setXYZ(i, sp.getX(i) + Math.sin(time + i) * dt * .3, y, sp.getZ(i));
  }
  sp.needsUpdate = true;

  if (!greetingShown && time > 10) { greeting.classList.add('show'); greetingShown = true; }
  const a = yaw + Math.sin(time * .12) * .08;
  camera.position.set(Math.sin(a) * dist, 9, Math.cos(a) * dist);
  camera.lookAt(0, 5, 0);
  composer.render();
}

renderer.setAnimationLoop(animate);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    renderer.setAnimationLoop(null);
  } else {
    clock.getDelta(); // discard the time spent in the background
    renderer.setAnimationLoop(animate);
  }
});
