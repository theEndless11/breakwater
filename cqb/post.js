// The world is lit and drawn in HDR, then seen through a body-worn camera: fisheye, fringing, motion blur, noise.
// The same pass carries the wound effects: shock, tunnel vision, blur and the fade to black.
CQB.post = (() => {
const { angDiff, clamp, damp } = CQB.util;
// Full-screen passes, without three's add-on composer: each is one shader on one quad.
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false; quadScene.add(quad);
const screenPass = (s) => new THREE.ShaderMaterial({ ...s, uniforms: THREE.UniformsUtils.clone(s.uniforms), depthTest: false, depthWrite: false, toneMapped: false });
const flatVert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const CopyShader = { uniforms: { tDiffuse: { value: null } }, vertexShader: flatVert, fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }` };
const BrightShader = { uniforms: { tDiffuse: { value: null } }, vertexShader: flatVert, fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
  void main() { vec3 c = min(texture2D(tDiffuse, vUv).rgb, vec3(12.0)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(c * smoothstep(0.85, 1.5, l), 1.0); }` };
const BlurShader = { uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: flatVert, fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;
  void main() { vec3 c = vec3(0.0); float w = 0.0; for (int i = -5; i <= 5; i++) { float k = exp(-float(i * i) / 10.0); c += texture2D(tDiffuse, vUv + uDir * float(i)).rgb * k; w += k; } gl_FragColor = vec4(c / w, 1.0); }` };
// Bloom in, filmic curve, then out to display values, which is what the lens pass expects.
const ToneShader = { uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, uBloom: { value: 0.4 }, uExposure: { value: 1 } }, vertexShader: flatVert, fragmentShader: `uniform sampler2D tDiffuse, tBloom; uniform float uBloom, uExposure; varying vec2 vUv;
  vec3 fit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
  void main() {
    vec3 c = (texture2D(tDiffuse, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom) * uExposure / 0.6;
    c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
    c = fit(c);
    c = clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
    gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
  }` };

// Half-resolution lighting pass, read from the world's depth buffer:
//  r = ambient occlusion: a hemisphere of samples around the depth-reconstructed normal.
//  g = in-scattered flashlight: the camera ray is marched through the beam, and each step is tested
//      against the light's own shadow map, so doorframes, bodies and shields cut shafts out of the haze.
const LightShader = {
  defines: { AO_N: 12, VOL_N: 24 },
  uniforms: {
    tDepth: { value: null }, tShadow: { value: null },
    uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
    uShadowMat: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() },
    uAO: { value: 1 }, uRadius: { value: 0.55 },
    uCamPos: { value: new THREE.Vector3() }, uLPos: { value: new THREE.Vector3() }, uLDir: { value: new THREE.Vector3(0, 0, -1) },
    uLCos: { value: 0.9 }, uLPenCos: { value: 0.95 }, uLRange: { value: 25 }, uLDecay: { value: 1.3 }, uLOn: { value: 0 }, uShadowOn: { value: 0 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp sampler2D; // the default (lowp) truncates depth reads into visible terraces
    #include <packing>
    uniform sampler2D tDepth, tShadow;
    uniform mat4 uProj, uInvProj, uCamWorld, uShadowMat;
    uniform vec2 uTexel;
    uniform vec3 uCamPos, uLPos, uLDir;
    uniform float uAO, uRadius, uLCos, uLPenCos, uLRange, uLDecay, uLOn, uShadowOn;
    varying vec2 vUv;

    vec3 viewPos(vec2 uv) {
      float d = texture2D(tDepth, uv).x;
      vec4 v = uInvProj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
      return v.xyz / v.w;
    }
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }

    void main() {
      float d = texture2D(tDepth, vUv).x;
      vec3 P = viewPos(vUv);
      float noise = ign(gl_FragCoord.xy);
      float ao = 1.0;
      if (d < 1.0 && uAO > 0.0) {
        vec3 pr = viewPos(vUv + vec2(uTexel.x, 0.0)), pl = viewPos(vUv - vec2(uTexel.x, 0.0));
        vec3 pu = viewPos(vUv + vec2(0.0, uTexel.y)), pd = viewPos(vUv - vec2(0.0, uTexel.y));
        vec3 dx = abs(pr.z - P.z) < abs(P.z - pl.z) ? pr - P : P - pl;
        vec3 dy = abs(pu.z - P.z) < abs(P.z - pd.z) ? pu - P : P - pd;
        vec3 N = normalize(cross(dx, dy));
        if (dot(N, P) > 0.0) N = -N;
        vec3 T = normalize(cross(abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), N));
        vec3 B = cross(N, T);
        float occ = 0.0;
        for (int i = 0; i < AO_N; i++) {
          float fi = (float(i) + noise) / float(AO_N);
          float phi = (float(i) + noise * 3.7) * 2.39996;
          float cz = 1.0 - fi * 0.9, sr = sqrt(1.0 - cz * cz);
          vec3 h = T * (cos(phi) * sr) + B * (sin(phi) * sr) + N * cz;
          vec3 S = P + h * uRadius * mix(0.12, 1.0, fi * fi);
          vec4 c = uProj * vec4(S, 1.0);
          vec2 suv = c.xy / c.w * 0.5 + 0.5;
          if (suv.x < 0.0 || suv.y < 0.0 || suv.x > 1.0 || suv.y > 1.0) continue;
          float sz = viewPos(suv).z;
          float range = smoothstep(0.0, 1.0, uRadius / abs(P.z - sz));
          occ += step(S.z + 0.025, sz) * range;
        }
        ao = pow(clamp(1.0 - occ / float(AO_N), 0.0, 1.0), uAO);
      }
      float scat = 0.0;
      if (uLOn > 0.0) {
        vec3 Pw = (uCamWorld * vec4(d < 1.0 ? P : normalize(P) * 40.0, 1.0)).xyz;
        vec3 rd = Pw - uCamPos;
        float L = min(length(rd), uLRange);
        rd = normalize(rd);
        float stepL = L / float(VOL_N), t = stepL * noise;
        for (int i = 0; i < VOL_N; i++) {
          vec3 X = uCamPos + rd * t;
          t += stepL;
          vec3 lx = X - uLPos;
          float dist = length(lx);
          vec3 ln = lx / max(dist, 1e-4);
          float cone = smoothstep(uLCos, uLPenCos, dot(ln, uLDir));
          if (cone <= 0.0) continue;
          float fall = clamp(1.0 - pow(dist / uLRange, 4.0), 0.0, 1.0);
          float att = cone * fall * fall / max(pow(dist, uLDecay), 0.35);
          float vis = 1.0;
          if (uShadowOn > 0.5) {
            vec4 sc = uShadowMat * vec4(X, 1.0);
            sc.xyz /= sc.w;
            if (sc.x > 0.0 && sc.y > 0.0 && sc.x < 1.0 && sc.y < 1.0 && sc.z < 1.0)
              vis = step(sc.z, unpackRGBAToDepth(texture2D(tShadow, sc.xy)) + 0.002);
          }
          scat += att * vis * (hg(dot(ln, -rd), 0.45) + 0.03) * stepL;
        }
      }
      gl_FragColor = vec4(ao, scat, 0.0, 1.0);
    }`,
};

// Full resolution: depth-aware upsample of the lighting pass, applied to the world colour.
const CompositeShader = {
  uniforms: {
    tColor: { value: null }, tDepth: { value: null }, tLight: { value: null },
    uLTexel: { value: new THREE.Vector2() }, uNear: { value: 0.03 }, uFar: { value: 200 },
    uLCol: { value: new THREE.Color() }, uDensity: { value: 0 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp sampler2D;
    #include <packing>
    uniform sampler2D tColor, tDepth, tLight;
    uniform vec2 uLTexel;
    uniform float uNear, uFar, uDensity;
    uniform vec3 uLCol;
    varying vec2 vUv;
    float vz(vec2 uv) { return perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
    void main() {
      vec4 c = texture2D(tColor, vUv);
      float z0 = vz(vUv);
      vec4 acc = vec4(0.0); float ws = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 uv = vUv + vec2(float(x), float(y)) * uLTexel;
        float w = exp(-abs(vz(uv) - z0) / max(abs(z0) * 0.04, 0.03)) * (x == 0 && y == 0 ? 2.0 : 1.0);
        acc += texture2D(tLight, uv) * w; ws += w;
      }
      acc /= max(ws, 1e-4);
c.rgb *= acc.x;
      c.rgb += uLCol * acc.y * uDensity;
      gl_FragColor = c;
    }`,
};

// Smudged lens cover: wiped arcs, fingerprints and dust that only show where a bright light sits behind them.
let dirtTex = null;
function lensDirt() {
  if (dirtTex) return dirtTex;
  const w = 512, h = 288, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = w; c.height = h;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  let sd = 77;
  const R = (a, b) => a + ((sd = (sd * 9301 + 49297) % 233280) / 233280) * (b - a);
  for (let i = 0; i < 60; i++) {
    const x = R(0, w), y = R(0, h), r = R(12, 70), gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${R(0.04, 0.16)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a0 = R(3.6, 4.4);
    g.strokeStyle = `rgba(255,255,255,${R(0.05, 0.12)})`; g.lineWidth = R(6, 18);
    g.beginPath(); g.arc(R(0, w), R(h * 0.3, h * 1.4), R(80, 260), a0, a0 + R(0.3, 0.9)); g.stroke();
  }
  for (let f = 0; f < 3; f++) {
    const x = R(w * 0.15, w * 0.85), y = R(h * 0.15, h * 0.85);
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1.2;
    for (let k = 2; k < 22; k += 2.2) { g.beginPath(); g.ellipse(x, y, k * 1.25, k, R(0, 3), 0, 6.28); g.stroke(); }
  }
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${R(0.08, 0.45)})`; g.beginPath(); g.arc(R(0, w), R(0, h), R(0.4, 1.8), 0, 7); g.fill(); }
  dirtTex = new THREE.CanvasTexture(c);
  return dirtTex;
}

// Lens geometry: corner-normalised barrel strength and the zoom that keeps the long edges just inside.
const DISTORT = 0.1, ZOOM = 0.92;
const LensShader = {
  uniforms: {
    tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uMotion: { value: new THREE.Vector2() },
    uDistort: { value: 0 }, uZoom: { value: 1 }, uCA: { value: 0 }, uGrain: { value: 0 }, uVig: { value: 0 }, uGrade: { value: 0 },
    uSat: { value: 1 }, uTunnel: { value: 0 }, uBlur: { value: 0 }, uFade: { value: 0 }, uVisor: { value: 0 },
    tGhost: { value: null }, uGhost: { value: 0 }, uBlob: { value: 0 }, uBlobPos: { value: new THREE.Vector2(0.5, 0.5) },
    uDropA: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uDropB: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
    uShutter: { value: 0 },
    tDirt: { value: null }, tGlare: { value: null }, uDirt: { value: 0 }, uSharp: { value: 0 }, uBlock: { value: 0 }, uWob: { value: 0 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tGhost, tDirt, tGlare;
    uniform float uDirt, uSharp, uBlock, uWob;
    uniform vec2 uRes, uMotion, uBlobPos;
    uniform float uTime, uDistort, uZoom, uCA, uGrain, uVig, uGrade, uSat, uTunnel, uBlur, uFade, uVisor, uGhost, uBlob, uShutter;
    // Blood on the lens glass. A: (x, y, radius, opacity), B: (run length, seed, -, -), all in screen uv.
    uniform vec4 uDropA[16], uDropB[16];
    varying vec2 vUv;

    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

    // Barrel distortion with radius normalised to the corner, so any aspect ratio gets the same curve.
    // Only the very corners fall outside the image circle.
    vec2 lens(vec2 uv) {
      vec2 s = vec2(uRes.x / uRes.y, 1.0);
      vec2 c = (uv - 0.5) * s;
      float r2 = dot(c, c) / dot(s * 0.5, s * 0.5);
      c *= uZoom * (1.0 + uDistort * r2 + uDistort * 0.35 * r2 * r2);
      return c / s + 0.5;
    }
    // Red and blue focus at slightly different radii.
    vec3 tap(vec2 uv) {
      vec2 d = uv - 0.5;
      return vec3(texture2D(tDiffuse, 0.5 + d * (1.0 + uCA)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, 0.5 + d * (1.0 - uCA)).b);
    }
    float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

    void main() {
      // Drops sit on the glass in front of the lens, so they are laid out in screen space and bend
      // the image behind them like little domes.
      vec2 asp = vec2(uRes.x / uRes.y, 1.0);
      float dropM = 0.0, thick = 0.0, glint = 0.0;
      vec2 refr = vec2(0.0);
      for (int i = 0; i < 16; i++) {
        vec4 A = uDropA[i];
        if (A.w <= 0.0) continue;
        vec4 B = uDropB[i];
        vec2 q = (vUv - A.xy) * asp;
        float ang = atan(q.y, q.x);
        float rr = A.z * (1.0 + 0.08 * sin(ang * 3.0 + B.y * 7.0) + 0.05 * sin(ang * 5.0 + B.y * 3.0) + 0.03 * sin(ang * 9.0 + B.y));
        float dd = length(q);
        float blob = 1.0 - smoothstep(rr * 0.5, rr * 1.1, dd); // so close to the lens it's out of focus
        float below = A.y - vUv.y;
        float k = clamp(below / max(B.x, 1e-4), 0.0, 1.0);
        float sw = A.z * (0.32 - 0.18 * k);
        float wig = q.x + 0.006 * sin(below * 55.0 + B.y * 10.0);
        float streak = step(0.0, below) * (1.0 - smoothstep(B.x * 0.8, B.x, below)) * (1.0 - smoothstep(sw * 0.55, sw, abs(wig)));
        streak = max(streak, step(0.0, below) * (1.0 - smoothstep(A.z * 0.45, A.z * 0.55, length(vec2(wig, below - B.x) )))) ;
        streak *= step(0.0001, B.x);
        float m = max(blob, streak) * A.w;
        dropM = max(dropM, m);
        float dome = blob * sqrt(max(0.0, 1.0 - dd * dd / (rr * rr)));
        thick = max(thick, max(dome, streak * 0.5) * A.w);
        refr += q / max(rr, 1e-4) * dome * A.w;
        glint = max(glint, A.w * blob * smoothstep(0.55, 0.0, length(q / max(rr, 1e-4) - vec2(-0.35, 0.4))));
      }
      vec2 uv = lens(vUv + refr * 0.035);
      // Rolling shutter: rows are read top to bottom, so a fast pan skews verticals.
      uv.x += uShutter * (vUv.y - 0.5);
      // Recoil and footfalls shake the housing while the rows are being read.
      uv.x += sin(vUv.y * 9.0 + uTime * 70.0) * uWob * 0.002;
      vec3 col;
      if (length(uMotion) > 0.0006) {
        col = vec3(0.0); float ws = 0.0;
        for (int i = 0; i < 8; i++) {
          float f = float(i) / 7.0 - 0.5, w = 1.0 - abs(f) * 1.2;
          col += tap(uv + uMotion * f) * w; ws += w;
        }
        col /= ws;
      } else col = tap(uv);
      if (uBlur > 0.0005) {
        vec3 b = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.7854 + uTime * 2.0;
          b += texture2D(tDiffuse, uv + vec2(cos(a), sin(a)) * uBlur * vec2(uRes.y / uRes.x, 1.0)).rgb;
        }
        col = mix(col, b / 8.0, 0.7);
      }
      if (uSharp > 0.0) {
        // Cheap in-camera sharpening, then what the encoder does on a fast pan: flat 8x8 blocks collapse to
        // their average while edges keep their detail.
        vec2 px = 1.0 / uRes;
        vec3 nb = (texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb
          + texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb) * 0.25;
        col = max(vec3(0.0), col + (texture2D(tDiffuse, uv).rgb - nb) * uSharp);
        if (uBlock > 0.3) {
          vec2 bk = px * 8.0, bu = floor(uv / bk) * bk + bk * 0.5, q = bk * 0.25;
          vec3 dc = (texture2D(tDiffuse, bu + q).rgb + texture2D(tDiffuse, bu - q).rgb
            + texture2D(tDiffuse, bu + vec2(q.x, -q.y)).rgb + texture2D(tDiffuse, bu + vec2(-q.x, q.y)).rgb) * 0.25;
          col = mix(col, dc, smoothstep(0.3, 1.0, uBlock) * 0.55 * (1.0 - smoothstep(0.04, 0.22, length(col - dc))));
        }
      }
      if (uDirt > 0.0) {
        // Veiling glare: light from bright sources spreads over the dirty cover and shows up the smudges.
        vec3 gl = texture2D(tGlare, uv).rgb * 0.4 + texture2D(tGlare, uv + vec2(0.07, 0.0)).rgb + texture2D(tGlare, uv - vec2(0.07, 0.0)).rgb
          + texture2D(tGlare, uv + vec2(0.0, 0.11)).rgb + texture2D(tGlare, uv - vec2(0.0, 0.11)).rgb;
        col += min(gl * 0.23, vec3(0.6)) * (texture2D(tDirt, vUv).r * 5.0 + 0.15) * uDirt;
      }
      // Outside the image circle the sensor sees nothing.
      vec2 e = smoothstep(vec2(0.0), vec2(0.015), uv) * smoothstep(vec2(0.0), vec2(0.015), 1.0 - uv);
      if (uDistort > 0.0) col *= e.x * e.y;

      // Body-cam grade: washed out, faintly cool, lifted blacks, highlights clipping early.
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 g = mix(vec3(l), col, 0.68) * vec3(0.97, 1.0, 1.0);
      g = min(g * 1.08, 1.0) * 0.94 + vec3(0.03, 0.033, 0.035);
      g = mix(g, g * g * (3.0 - 2.0 * g), 0.22);
      col = mix(col, g, uGrade);
      l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      // Flash blindness: the bleached retina keeps a washed-out image of the moment of the flash, and the
      // spot that took the brightest light stays a dark, tinted blot after everything else recovers.
      if (uGhost > 0.001) {
        float gl = dot(texture2D(tGhost, uv).rgb, vec3(0.2126, 0.7152, 0.0722));
        col = mix(col, vec3(min(1.0, gl * 1.5 + 0.3)), uGhost);
      }
      if (uBlob > 0.001) {
        vec2 bd = (uv - uBlobPos) * vec2(uRes.x / uRes.y, 1.0);
        float r2 = dot(bd, bd);
        float spot = exp(-r2 / 0.03), rim = exp(-r2 / 0.06) - spot;
        col = mix(col, col * vec3(0.22, 0.3, 0.26), uBlob * spot);
        col += uBlob * rim * vec3(0.05, 0.0, 0.07); // faint magenta fringe: the complementary colour

      }

      if (dropM > 0.001) {
        // Thin blood is a red filter; thick blood is near-opaque, and the wet surface catches light.
        vec3 tint = col * vec3(0.6, 0.05, 0.035) + vec3(0.025, 0.0, 0.0);
        col = mix(col, tint * (1.0 - thick * 0.8), clamp(dropM * 0.92, 0.0, 1.0));
        col += glint * vec3(0.18, 0.1, 0.09) * (0.3 + l);
      }
      vec2 p = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
      float r = length(p) / length(vec2(uRes.x / uRes.y, 1.0) * 0.5);
      col *= mix(1.0, smoothstep(1.25, 0.35, r), uVig);
      col *= mix(1.0, 1.0 - smoothstep(mix(0.95, 0.1, uTunnel), mix(1.4, 0.55, uTunnel), r), min(1.0, uTunnel * 3.0));
      if (uVisor > 0.0) {
        // Altyn visor: thick glass with a dark frame and a faint green cast.
        float fr = smoothstep(0.0, 0.06, -sdBox(p - vec2(0.0, 0.04), vec2(uRes.x / uRes.y * 0.47, 0.42), 0.18));
        col = mix(col, col * vec3(0.84, 0.92, 0.86) * mix(0.18, 1.0, fr), uVisor);
        col += uVisor * 0.012 * smoothstep(0.08, 0.0, abs(p.x * 0.5 + p.y - 0.3)) * fr;
      }
      float n = hash(vUv * uRes + fract(uTime * 7.13) * 431.0) - 0.5;
      float n2 = hash(floor(vUv * uRes * 0.5) + fract(uTime * 3.71) * 97.0) - 0.5;
      col += (n * 0.7 + n2 * 0.3) * uGrain * (1.15 - l);
      col *= 1.0 - uFade;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

// Lens blood: runs down while it's wet, slows as it thickens, then dries and is wiped off with the fade.
function runDrops(drops, u, dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.age += dt;
    if (d.age > d.life) { drops.splice(i, 1); continue; }
    d.run = Math.min(d.runMax, d.run + d.runV * dt * Math.max(0, 1 - d.age / 12));
  }
  for (let i = 0; i < 16; i++) {
    const d = drops[i];
    if (!d) { u.uDropA.value[i].w = 0; continue; }
    const a = Math.min(1, d.age * 30) * Math.min(1, (d.life - d.age) / 4);
    u.uDropA.value[i].set(d.x, d.y, d.r, a);
    u.uDropB.value[i].set(d.run, d.seed, 0, 0);
  }
}

// Blood thrown onto the bodycam glass. (x, y) in screen uv, near the centre of the spray.
function splatter(drops, n, x = 0.5, y = 0.5, spread = 0.25) {
  for (let i = 0; i < n; i++) {
    const big = Math.random() < 0.25;
    const d = {
      x: Math.min(0.97, Math.max(0.03, x + (Math.random() - 0.5) * spread * 2)),
      y: Math.min(0.97, Math.max(0.05, y + (Math.random() - 0.5) * spread * 1.6)),
      r: big ? 0.03 + Math.random() * 0.04 : 0.006 + Math.random() * 0.018,
      seed: Math.random() * 10, age: 0, run: 0,
      runV: (big ? 0.02 : 0.004) * (0.4 + Math.random()), runMax: big ? 0.12 + Math.random() * 0.3 : Math.random() * 0.06,
      life: 22 + Math.random() * 14,
    };
    drops.push(d);
    if (drops.length > 16) drops.shift();
  }
}

class PostFX {
  constructor(renderer, game) {
    this.renderer = renderer;
    this.game = game;
    this.quality = null;
    this.prev = { yaw: 0, pitch: 0 };
    this.motion = new THREE.Vector2();
    this.time = 0;
    this.haze = 0;      // gunsmoke and plaster dust hanging in the air; the beam shows it
    this.drops = [];    // blood on the lens
    this.shake = 0; this.pan = 0;
  }

  // Recoil and footfalls rattle the camera housing.
  kick(k) { this.shake = Math.min(1.6, this.shake + k); }

  // Gunfire fills a closed house with smoke that hangs for half a minute.
  addHaze(k) { this.haze = Math.min(2, this.haze + k); }

  splatter(n, x, y, spread) { splatter(this.drops, n, x, y, spread); }
  clearLens() { this.drops = []; }

  // 'high': MSAA, occlusion, bloom and lens; 'medium': the same with fewer samples; 'low': straight to screen.
  setQuality(q) {
    if (q === this.quality) return;
    this.quality = q;
    for (const t of Object.values(this.rt || {})) { t.depthTexture?.dispose(); t.dispose(); }
    for (const s of Object.values(this.pass || {})) s.dispose();
    this.rt = this.pass = null;
    this.renderer.setPixelRatio(q === 'high' ? Math.min(devicePixelRatio, 1.5) : 1);
    this.game.canvas.style.filter = '';
    if (q !== 'low') {
      const half = { type: THREE.HalfFloatType, depthBuffer: false }, hq = q === 'high';
      this.rt = {
        world: new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: hq ? 4 : 0, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) }),
        light: new THREE.WebGLRenderTarget(1, 1, half), comp: new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: hq ? 4 : 0 }),
        bright: new THREE.WebGLRenderTarget(1, 1, half), blur: new THREE.WebGLRenderTarget(1, 1, half),
        out: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), ghost: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }),
      };
      const P = (this.pass = {
        light: screenPass({ ...LightShader, defines: { AO_N: hq ? 12 : 8, VOL_N: hq ? 24 : 14 } }), comp: screenPass(CompositeShader), bright: screenPass(BrightShader), blur: screenPass(BlurShader), tone: screenPass(ToneShader), copy: screenPass(CopyShader), lens: screenPass(LensShader),
      }), R = this.rt;
      P.light.uniforms.tDepth.value = P.comp.uniforms.tDepth.value = R.world.depthTexture;
      P.comp.uniforms.tColor.value = R.world.texture; P.comp.uniforms.tLight.value = R.light.texture;
      P.bright.uniforms.tDiffuse.value = P.tone.uniforms.tDiffuse.value = R.comp.texture;
      P.tone.uniforms.tBloom.value = P.lens.uniforms.tGlare.value = R.bright.texture;
      P.copy.uniforms.tDiffuse.value = P.lens.uniforms.tDiffuse.value = R.out.texture;
      P.lens.uniforms.tGhost.value = R.ghost.texture; P.lens.uniforms.tDirt.value = lensDirt();
      this.lens = P.lens;
    }
    this.resize();
  }

  // Field of view to render at so the fisheye shows a wider scene at the same centre scale.
  lensFov(fov) {
    if (!this.rt || !this.game.settings.lens) return fov;
    const t = Math.tan(THREE.MathUtils.degToRad(fov) / 2) / ZOOM;
    return THREE.MathUtils.radToDeg(2 * Math.atan(t));
  }

  resize() {
    const r = this.renderer;
    r.setSize(innerWidth, innerHeight, false);
    if (!this.rt) return;
    const w = Math.max(2, Math.floor(innerWidth * r.getPixelRatio())), h = Math.max(2, Math.floor(innerHeight * r.getPixelRatio())), R = this.rt, P = this.pass;
    for (const k of ['world', 'comp', 'out']) R[k].setSize(w, h);
    for (const k of ['light', 'ghost']) R[k].setSize(w >> 1, h >> 1);
    for (const k of ['bright', 'blur']) R[k].setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    P.light.uniforms.uTexel.value.set(1 / w, 1 / h);
    P.comp.uniforms.uLTexel.value.set(2 / w, 2 / h);
    P.lens.uniforms.uRes.value.set(w, h);
  }

  // Dynamic resolution: give up pixels before frame rate, take them back when there's headroom.
  adapt(dt) {
    if (!this.rt || document.hidden || dt <= 0) return;
    // A lone hitch (loading, a shader compiling) isn't a slow machine; ten slow frames in a row is.
    this.slow = dt >= 0.045 ? (this.slow || 0) + 1 : 0;
    if (this.slow && this.slow < 10) return;
    this.ema = damp(this.ema || dt, dt, 1.5, dt);
    this.adaptT = (this.adaptT || 0) + dt;
    if (this.adaptT < 1.5) return;
    const r = this.renderer, max = this.quality === 'high' ? Math.min(devicePixelRatio, 1.5) : 1, cur = r.getPixelRatio(), fps = 1 / this.ema;
    this.good = fps > 57 ? (this.good || 0) + 1 : 0;
    let next = cur;
    if (fps < 46) { next = Math.max(0.55, cur * 0.86); this.holdT = this.time + 25; }
    else if (this.good >= 3 && cur < max && this.time > (this.holdT || 0)) next = Math.min(max, cur * 1.1);
    this.adaptT = 0;
    if (Math.abs(next - cur) > 0.02) { r.setPixelRatio(next); this.resize(); }
  }

  // Freeze the current frame for the afterimage (taken on the next render).
  grabGhost() { this.ghostPending = true; }

  // fx: {gray, tunnel, blur, fade, visor, grain, lens, ghost, blob, blobPos}
  render(dt, fx) {
    const g = this.game, cam = g.camera;
    this.time += dt;
    // Camera rotation this frame becomes screen-space blur (a rolling, slow shutter).
    const dy = angDiff(this.prev.yaw, cam.rotation.y), dp = cam.rotation.x - this.prev.pitch;
    this.prev.yaw = cam.rotation.y; this.prev.pitch = cam.rotation.x;
    const fovV = THREE.MathUtils.degToRad(cam.fov), fovH = 2 * Math.atan(Math.tan(fovV / 2) * cam.aspect);
    const mx = dt > 0 ? (dy / fovH) * 0.7 : 0, my = dt > 0 ? (dp / fovV) * 0.7 : 0;
    const ml = Math.hypot(mx, my), cap = 0.05;
    this.motion.set(mx, my).multiplyScalar(fx.lens && ml < 0.3 ? Math.min(1, cap / Math.max(ml, 1e-6)) : 0);

    if (!this.rt) {
      // Low quality: CSS does the wound desaturation.
      const f = `grayscale(${fx.gray.toFixed(2)}) brightness(${(1 - fx.fade).toFixed(2)})`;
      if (g.canvas.style.filter !== f) g.canvas.style.filter = f;
      const r = this.renderer;
      r.setRenderTarget(null);
      r.clear();
      r.render(g.scene, cam);
      if (g.running && g.local.alive) g.local.renderViewmodel(r);
      return;
    }
    this.haze *= Math.exp(-dt / 28);
    const u = this.lens.uniforms, on = fx.lens ? 1 : 0;
    runDrops(this.drops, u, dt);
    u.uShutter.value = this.motion.x * 0.9 * on;
    this.shake *= Math.exp(-dt * 9);
    this.pan = damp(this.pan, dt > 0 ? Math.min(1, (Math.hypot(dy, dp) / dt) * 0.15) : 0, 10, dt);
    u.uWob.value = this.shake * on;
    u.uBlock.value = this.pan * on;
    u.uSharp.value = 0.5 * on;
    u.uDirt.value = on;
    u.uTime.value = this.time;
    u.uMotion.value.copy(this.motion);
    u.uDistort.value = DISTORT * on;
    u.uZoom.value = on ? ZOOM : 1;
    u.uCA.value = 0.005 * on + fx.blur * 0.6;
    u.uGrain.value = (0.045 + fx.grain * 0.06) * on + fx.gray * 0.03;
    u.uVig.value = 0.5 * on + 0.15;
    u.uGrade.value = on;
    u.uSat.value = clamp(1 - fx.gray, 0, 1);
    u.uTunnel.value = fx.tunnel;
    u.uBlur.value = fx.blur;
    u.uFade.value = fx.fade;
    u.uVisor.value = fx.visor;
    u.uGhost.value = fx.ghost;
    u.uBlob.value = fx.blob;
    if (fx.blobPos) u.uBlobPos.value.copy(fx.blobPos);
    this.pass.tone.uniforms.uBloom.value = 0.3 + fx.grain * 0.2;
    this.draw();
  }

  // The local officer's beam (weapon light, else shield light) is the one drawn through the haze.
  beam() {
    const L = this.game.local;
    if (!this.game.running || !L.alive) return null;
    return L.light.intensity > 0 ? L.light : L.shieldSpot.intensity > 0 ? L.shieldSpot : null;
  }
  draw() {
    const g = this.game, cam = g.camera, r = this.renderer, R = this.rt, P = this.pass, auto = r.autoClear;
    r.autoClear = false;
    const pass = (p, target) => { r.setRenderTarget(target); quad.material = p; r.render(quadScene, quadCam); };
    r.setRenderTarget(R.world); r.clear(); r.render(g.scene, cam);
    const u = P.light.uniforms, cu = P.comp.uniforms, l = this.beam();
    u.uProj.value.copy(cam.projectionMatrix); u.uInvProj.value.copy(cam.projectionMatrixInverse); u.uCamWorld.value.copy(cam.matrixWorld);
    cam.getWorldPosition(u.uCamPos.value);
    u.uLOn.value = 0; cu.uDensity.value = 0;
    if (l) {
      l.getWorldPosition(u.uLPos.value);
      l.target.getWorldPosition(u.uLDir.value).sub(u.uLPos.value).normalize();
      u.uLCos.value = Math.cos(l.angle); u.uLPenCos.value = Math.cos(l.angle * (1 - l.penumbra));
      u.uLRange.value = l.distance || 25; u.uLDecay.value = l.decay;
      const map = l.castShadow && l.shadow.map;
      u.uShadowOn.value = map ? 1 : 0;
      if (map) { u.tShadow.value = map.texture; u.uShadowMat.value.copy(l.shadow.matrix); }
      u.uLOn.value = 1;
      cu.uLCol.value.copy(l.color).multiplyScalar(l.intensity);
      cu.uDensity.value = 0.012 + this.haze * 0.05;
    }
    pass(P.light, R.light);
    cu.uNear.value = cam.near; cu.uFar.value = cam.far;
    r.setRenderTarget(R.comp); r.clear();
    pass(P.comp, R.comp);
    if (g.running && g.local.alive) g.local.renderViewmodel(r);
    pass(P.bright, R.bright);
    const b = P.blur.uniforms, w = R.bright.width, h = R.bright.height;
    for (const k of [1, 2.4]) {
      b.tDiffuse.value = R.bright.texture; b.uDir.value.set(k / w, 0); pass(P.blur, R.blur);
      b.tDiffuse.value = R.blur.texture; b.uDir.value.set(0, k / h); pass(P.blur, R.bright);
    }
    P.tone.uniforms.uExposure.value = r.toneMappingExposure;
    pass(P.tone, R.out);
    if (this.ghostPending) { this.ghostPending = false; pass(P.copy, R.ghost); }
    pass(P.lens, null);
    r.autoClear = auto;
  }
}
return { PostFX, LensShader, screenPass, runDrops, splatter, DISTORT, ZOOM };
})();
