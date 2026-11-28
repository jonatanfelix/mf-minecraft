// Rootrise — the WebGL layer: a dusk sky painted in a shader, chunk meshes of the
// island, drifting pollen, dust from broken blocks and a wireframe on the block you face.

import { createAtlas, createGlowSprite } from './textures.js';
import { meshChunk } from './mesher.js';

// ----------------------------------------------------------------- math

export function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

function lookAt(out, eye, center, up) {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

function multiply(out, a, b) {
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[r] * b[c * 4] +
        a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] +
        a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

// ----------------------------------------------------------------- shaders

const TERRAIN_VS = `
attribute vec3 aPos;
attribute vec2 aUV;
attribute float aShade;
uniform mat4 uViewProj;
uniform vec3 uCam;
varying vec2 vUV;
varying float vShade;
varying float vFog;
void main() {
  vUV = aUV;
  vShade = aShade;
  float dist = distance(aPos, uCam);
  vFog = clamp((dist - 34.0) / 52.0, 0.0, 1.0);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const TERRAIN_FS = `
precision mediump float;
uniform sampler2D uAtlas;
uniform vec3 uFog;
varying vec2 vUV;
varying float vShade;
varying float vFog;
void main() {
  vec3 c = texture2D(uAtlas, vUV).rgb;
  c = min(c * vShade, vec3(1.0));
  c = mix(c, uFog, vFog);
  gl_FragColor = vec4(c, 1.0);
}`;

const SKY_VS = `
attribute vec2 aPos;
uniform vec3 uFwd;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTan;
uniform float uAspect;
varying vec3 vDir;
void main() {
  vDir = uFwd + uRight * aPos.x * uTan * uAspect + uUp * aPos.y * uTan;
  gl_Position = vec4(aPos, 1.0, 1.0);
}`;

const SKY_FS = `
precision highp float;
varying vec3 vDir;
uniform vec3 uSun;
uniform float uTime;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += noise(p) * a;
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 zenith = vec3(0.052, 0.050, 0.135);
  vec3 middle = vec3(0.230, 0.180, 0.350);
  vec3 horizon = vec3(0.960, 0.545, 0.330);
  vec3 col = mix(horizon, middle, smoothstep(-0.02, 0.34, h));
  col = mix(col, zenith, smoothstep(0.20, 0.86, h));

  vec3 sun = normalize(uSun);
  float s = max(dot(d, sun), 0.0);
  col += vec3(1.0, 0.74, 0.42) * pow(s, 260.0) * 1.5;
  col += vec3(1.0, 0.52, 0.26) * pow(s, 9.0) * 0.18;
  float disk = smoothstep(0.9992, 0.9997, s);
  col += vec3(1.0, 0.93, 0.76) * disk * 2.2;

  float starSeed = hash(floor(d.xz / (abs(h) + 0.32) * 90.0));
  float star = step(0.9988, starSeed) * smoothstep(0.06, 0.55, h);
  col += vec3(0.85, 0.92, 1.0) * star * 0.9;

  vec2 cp = d.xz / (abs(h) + 0.22) * 0.85 + vec2(uTime * 0.0045, uTime * 0.0025);
  float cloud = fbm(cp * 1.25);
  cloud = smoothstep(0.52, 0.86, cloud) * smoothstep(-0.03, 0.28, h);
  col = mix(col, vec3(0.80, 0.46, 0.44), cloud * 0.32);

  col = mix(col, vec3(0.115, 0.090, 0.195), smoothstep(0.0, -0.30, h));
  gl_FragColor = vec4(col, 1.0);
}`;

const POINT_VS = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aSize;
uniform mat4 uViewProj;
uniform float uScale;
varying vec3 vColor;
void main() {
  vec4 p = uViewProj * vec4(aPos, 1.0);
  gl_Position = p;
  gl_PointSize = clamp(aSize * uScale / max(p.w, 0.35), 1.0, 220.0);
  vColor = aColor;
}`;

const POINT_FS = `
precision mediump float;
uniform sampler2D uSprite;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(uSprite, gl_PointCoord);
  gl_FragColor = vec4(vColor, t.a);
}`;

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uViewProj;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const LINE_FS = `
precision mediump float;
uniform vec4 uColor;
void main() {
  gl_FragColor = uColor;
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(sh)}`);
  }
  return sh;
}

function program(gl, vs, fs, attrs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(`link: ${gl.getProgramInfoLog(p)}`);
  }
  const out = { program: p, attrib: {}, uniform: {} };
  for (const name of attrs) out.attrib[name] = gl.getAttribLocation(p, name);
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    const key = info.name.replace(/\[0\]$/, '');
    out.uniform[key] = gl.getUniformLocation(p, key);
  }
  return out;
}

// ----------------------------------------------------------------- particles

const MAX_PARTICLES = 640;

class Particles {
  constructor() {
    this.x = new Float32Array(MAX_PARTICLES);
    this.y = new Float32Array(MAX_PARTICLES);
    this.z = new Float32Array(MAX_PARTICLES);
    this.vx = new Float32Array(MAX_PARTICLES);
    this.vy = new Float32Array(MAX_PARTICLES);
    this.vz = new Float32Array(MAX_PARTICLES);
    this.life = new Float32Array(MAX_PARTICLES);
    this.maxLife = new Float32Array(MAX_PARTICLES);
    this.size = new Float32Array(MAX_PARTICLES);
    this.r = new Float32Array(MAX_PARTICLES);
    this.g = new Float32Array(MAX_PARTICLES);
    this.b = new Float32Array(MAX_PARTICLES);
    this.gravity = new Float32Array(MAX_PARTICLES);
    this.count = 0;
  }

  spawn(x, y, z, vx, vy, vz, life, size, r, g, b, gravity = 0) {
    if (this.count >= MAX_PARTICLES) return;
    const i = this.count++;
    this.x[i] = x; this.y[i] = y; this.z[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = life; this.maxLife[i] = life;
    this.size[i] = size;
    this.r[i] = r; this.g[i] = g; this.b[i] = b;
    this.gravity[i] = gravity;
  }

  /** Ambient pollen that keeps the air alive and shows depth around the camera. */
  ambient(px, py, pz, dt, target = 110) {
    this.ambientAccum = (this.ambientAccum ?? 0) + dt * 26;
    while (this.ambientAccum > 1 && this.count < target) {
      this.ambientAccum -= 1;
      const a = Math.random() * Math.PI * 2;
      const rad = 3 + Math.random() * 22;
      const x = px + Math.cos(a) * rad;
      const z = pz + Math.sin(a) * rad;
      const y = py + (Math.random() - 0.4) * 14;
      this.spawn(
        x, y, z,
        (Math.random() - 0.5) * 0.25,
        0.05 + Math.random() * 0.22,
        (Math.random() - 0.5) * 0.25,
        4 + Math.random() * 5,
        0.06 + Math.random() * 0.08,
        1.0, 0.78, 0.45,
        0,
      );
    }
  }

  burst(x, y, z, kind, rng = Math.random) {
    if (kind === 'break') {
      for (let i = 0; i < 16; i++) {
        const a = rng() * Math.PI * 2;
        const s = 0.6 + rng() * 1.8;
        this.spawn(
          x + rng(), y + rng(), z + rng(),
          Math.cos(a) * s, 0.8 + rng() * 2.6, Math.sin(a) * s,
          0.45 + rng() * 0.5,
          0.13 + rng() * 0.12,
          0.52 + rng() * 0.18, 0.46 + rng() * 0.14, 0.30,
          9,
        );
      }
    } else if (kind === 'leaf') {
      for (let i = 0; i < 12; i++) {
        const a = rng() * Math.PI * 2;
        this.spawn(
          x + 0.5, y + 0.5, z + 0.5,
          Math.cos(a) * 1.5, 0.6 + rng() * 1.6, Math.sin(a) * 1.5,
          0.5 + rng() * 0.4, 0.11 + rng() * 0.08,
          0.55, 0.85, 0.36, 6,
        );
      }
    } else if (kind === 'ember') {
      for (let i = 0; i < 26; i++) {
        const a = rng() * Math.PI * 2;
        const s = 1.2 + rng() * 2.4;
        this.spawn(
          x + 0.5, y + 0.5, z + 0.5,
          Math.cos(a) * s, 1.4 + rng() * 2.6, Math.sin(a) * s,
          0.7 + rng() * 0.8, 0.1 + rng() * 0.16,
          1.0, 0.76, 0.38, -1.2,
        );
      }
      this.halo(x + 0.5, y + 0.5, z + 0.5);
    } else if (kind === 'rot') {
      for (let i = 0; i < 12; i++) {
        const a = rng() * Math.PI * 2;
        this.spawn(
          x + rng(), y + rng(), z + rng(),
          Math.cos(a) * 0.7, -0.2 - rng() * 0.7, Math.sin(a) * 0.7,
          0.8 + rng() * 0.9, 0.18 + rng() * 0.16,
          0.36, 0.24, 0.42, 3,
        );
      }
    } else if (kind === 'place') {
      for (let i = 0; i < 7; i++) {
        const a = rng() * Math.PI * 2;
        this.spawn(
          x + 0.5 + Math.cos(a) * 0.5, y + 0.2, z + 0.5 + Math.sin(a) * 0.5,
          Math.cos(a) * 0.9, 0.5 + rng() * 0.7, Math.sin(a) * 0.9,
          0.35 + rng() * 0.3, 0.08 + rng() * 0.08,
          0.7, 0.76, 0.52, 4,
        );
      }
    }
  }

  halo(x, y, z, r = 1.0, g = 0.68, b = 0.34, size = 1.5, life = 2.4) {
    this.spawn(x, y, z, 0, 0, 0, life, size, r, g, b, 0);
  }

  update(dt) {
    for (let i = this.count - 1; i >= 0; i--) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const last = --this.count;
        this.x[i] = this.x[last]; this.y[i] = this.y[last]; this.z[i] = this.z[last];
        this.vx[i] = this.vx[last]; this.vy[i] = this.vy[last]; this.vz[i] = this.vz[last];
        this.life[i] = this.life[last]; this.maxLife[i] = this.maxLife[last];
        this.size[i] = this.size[last]; this.gravity[i] = this.gravity[last];
        this.r[i] = this.r[last]; this.g[i] = this.g[last]; this.b[i] = this.b[last];
        continue;
      }
      this.vy[i] -= this.gravity[i] * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      this.z[i] += this.vz[i] * dt;
      const drag = this.gravity[i] ? 1.6 : 0.2;
      this.vx[i] *= 1 - Math.min(1, drag * dt);
      this.vz[i] *= 1 - Math.min(1, drag * dt);
    }
  }
}

// ----------------------------------------------------------------- renderer

export class Renderer {
  constructor(canvas) {
    const opts = { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' };
    const gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts);
    if (!gl) throw new Error('WebGL is unavailable in this browser');
    this.gl = gl;
    this.canvas = canvas;
    this.uint = !!gl.getExtension('OES_element_index_uint') || typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;

    this.terrain = program(gl, TERRAIN_VS, TERRAIN_FS, ['aPos', 'aUV', 'aShade']);
    this.sky = program(gl, SKY_VS, SKY_FS, ['aPos']);
    this.points = program(gl, POINT_VS, POINT_FS, ['aPos', 'aColor', 'aSize']);
    this.lines = program(gl, LINE_VS, LINE_FS, ['aPos']);

    this.atlasCanvas = createAtlas();
    this.atlas = this.texture(this.atlasCanvas);
    this.sprite = this.texture(createGlowSprite());
    this.particles = new Particles();
    this.chunks = new Map();
    this.proj = new Float32Array(16);
    this.view = new Float32Array(16);
    this.viewProj = new Float32Array(16);
    this.identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    this.fogColor = [0.235, 0.185, 0.310];
    this.sunDir = [-0.42, 0.10, -0.90];
    this.fov = (72 * Math.PI) / 180;
    this.time = 0;
    this.width = 0;
    this.height = 0;

    this.skyQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    this.lineBuf = gl.createBuffer();
    this.pointPos = gl.createBuffer();
    this.pointColor = gl.createBuffer();
    this.pointSize = gl.createBuffer();
    this.pointData = new Float32Array(MAX_PARTICLES * 3);
    this.colorData = new Float32Array(MAX_PARTICLES * 3);
    this.sizeData = new Float32Array(MAX_PARTICLES);

    this.highlight = null;
    this.resize();
  }

  texture(source) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.gl.viewport(0, 0, w, h);
  }

  // ---- chunk meshes

  clear() {
    const gl = this.gl;
    for (const c of this.chunks.values()) {
      gl.deleteBuffer(c.pos);
      gl.deleteBuffer(c.uv);
      gl.deleteBuffer(c.shade);
      gl.deleteBuffer(c.idx);
    }
    this.chunks.clear();
    this.particles.count = 0;
  }

  syncWorld(world, budget = 6) {
    if (!world) return;
    let built = 0;
    for (const key of world.dirty) {
      if (built >= budget) break;
      world.dirty.delete(key);
      this.buildChunk(world, key);
      built++;
    }
  }

  buildChunk(world, key) {
    const gl = this.gl;
    const [cx, cy, cz] = key.split(',').map(Number);
    const old = this.chunks.get(key);
    if (old) {
      gl.deleteBuffer(old.pos);
      gl.deleteBuffer(old.uv);
      gl.deleteBuffer(old.shade);
      gl.deleteBuffer(old.idx);
      this.chunks.delete(key);
    }
    const mesh = meshChunk(world, cx, cy, cz);
    if (!mesh) return;
    const pos = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
    const uv = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uv);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW);
    const shade = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, shade);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.shades, gl.STATIC_DRAW);
    const idx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    this.chunks.set(key, {
      pos, uv, shade, idx,
      count: mesh.indices.length,
      big: mesh.big,
    });
  }

  // ---- frame

  render(camera, world, target, dt = 0.016) {
    const gl = this.gl;
    this.resize();
    this.time += dt;
    this.particles.ambient(camera.x, camera.y, camera.z, dt);

    const aspect = this.width / this.height;
    perspective(this.proj, this.fov, aspect, 0.08, 240);

    const cp = Math.cos(camera.pitch);
    const sp = Math.sin(camera.pitch);
    const cy = Math.cos(camera.yaw);
    const sy = Math.sin(camera.yaw);
    const fwd = [-sy * cp, sp, -cy * cp];
    const right = [cy, 0, -sy];
    const up = [
      right[1] * fwd[2] - right[2] * fwd[1],
      right[2] * fwd[0] - right[0] * fwd[2],
      right[0] * fwd[1] - right[1] * fwd[0],
    ];
    const eye = [camera.x, camera.y, camera.z];
    lookAt(this.view, eye, [eye[0] + fwd[0], eye[1] + fwd[1], eye[2] + fwd[2]], up);
    multiply(this.viewProj, this.proj, this.view);

    gl.clearColor(this.fogColor[0], this.fogColor[1], this.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    // sky
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    const sky = this.sky;
    gl.useProgram(sky.program);
    gl.uniform3f(sky.uniform.uFwd, fwd[0], fwd[1], fwd[2]);
    gl.uniform3f(sky.uniform.uRight, right[0], right[1], right[2]);
    gl.uniform3f(sky.uniform.uUp, up[0], up[1], up[2]);
    gl.uniform1f(sky.uniform.uTan, Math.tan(this.fov / 2));
    gl.uniform1f(sky.uniform.uAspect, aspect);
    gl.uniform3f(sky.uniform.uSun, this.sunDir[0], this.sunDir[1], this.sunDir[2]);
    gl.uniform1f(sky.uniform.uTime, this.time);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuad);
    gl.enableVertexAttribArray(sky.attrib.aPos);
    gl.vertexAttribPointer(sky.attrib.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);

    // terrain
    const t = this.terrain;
    gl.useProgram(t.program);
    gl.uniformMatrix4fv(t.uniform.uViewProj, false, this.viewProj);
    gl.uniform3f(t.uniform.uCam, eye[0], eye[1], eye[2]);
    gl.uniform3f(t.uniform.uFog, this.fogColor[0], this.fogColor[1], this.fogColor[2]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(t.uniform.uAtlas, 0);
    for (const chunk of this.chunks.values()) {
      gl.bindBuffer(gl.ARRAY_BUFFER, chunk.pos);
      gl.enableVertexAttribArray(t.attrib.aPos);
      gl.vertexAttribPointer(t.attrib.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, chunk.uv);
      gl.enableVertexAttribArray(t.attrib.aUV);
      gl.vertexAttribPointer(t.attrib.aUV, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, chunk.shade);
      gl.enableVertexAttribArray(t.attrib.aShade);
      gl.vertexAttribPointer(t.attrib.aShade, 1, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, chunk.idx);
      gl.drawElements(gl.TRIANGLES, chunk.count, chunk.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    }

    // particles
    this.particles.update(dt);
    const n = this.particles.count;
    if (n > 0) {
      const p = this.particles;
      for (let i = 0; i < n; i++) {
        this.pointData[i * 3] = p.x[i];
        this.pointData[i * 3 + 1] = p.y[i];
        this.pointData[i * 3 + 2] = p.z[i];
        const fade = Math.min(1, p.life[i] / (p.maxLife[i] * 0.6));
        this.colorData[i * 3] = p.r[i] * fade;
        this.colorData[i * 3 + 1] = p.g[i] * fade;
        this.colorData[i * 3 + 2] = p.b[i] * fade;
        this.sizeData[i] = p.size[i];
      }
      const pt = this.points;
      gl.useProgram(pt.program);
      gl.uniformMatrix4fv(pt.uniform.uViewProj, false, this.viewProj);
      gl.uniform1f(pt.uniform.uScale, this.height * 0.9);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sprite);
      gl.uniform1i(pt.uniform.uSprite, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pointPos);
      gl.bufferData(gl.ARRAY_BUFFER, this.pointData.subarray(0, n * 3), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(pt.attrib.aPos);
      gl.vertexAttribPointer(pt.attrib.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pointColor);
      gl.bufferData(gl.ARRAY_BUFFER, this.colorData.subarray(0, n * 3), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(pt.attrib.aColor);
      gl.vertexAttribPointer(pt.attrib.aColor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pointSize);
      gl.bufferData(gl.ARRAY_BUFFER, this.sizeData.subarray(0, n), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(pt.attrib.aSize);
      gl.vertexAttribPointer(pt.attrib.aSize, 1, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // block wireframe
    if (target) {
      const ln = this.lines;
      gl.useProgram(ln.program);
      gl.uniformMatrix4fv(ln.uniform.uViewProj, false, this.viewProj);
      gl.uniform4f(ln.uniform.uColor, 1.0, 0.86, 0.66, 0.85);
      const e = 0.003;
      const x0 = target.x - e, y0 = target.y - e, z0 = target.z - e;
      const x1 = target.x + 1 + e, y1 = target.y + 1 + e, z1 = target.z + 1 + e;
      const L = [
        x0, y0, z0, x1, y0, z0, x1, y0, z0, x1, y0, z1,
        x1, y0, z1, x0, y0, z1, x0, y0, z1, x0, y0, z0,
        x0, y1, z0, x1, y1, z0, x1, y1, z0, x1, y1, z1,
        x1, y1, z1, x0, y1, z1, x0, y1, z1, x0, y1, z0,
        x0, y0, z0, x0, y1, z0, x1, y0, z0, x1, y1, z0,
        x1, y0, z1, x1, y1, z1, x0, y0, z1, x0, y1, z1,
      ];
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(ln.attrib.aPos);
      gl.vertexAttribPointer(ln.attrib.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.disable(gl.DEPTH_TEST);
      gl.drawArrays(gl.LINES, 0, 24);
      gl.enable(gl.DEPTH_TEST);
    }
  }
}
