// One shared set of rigid meshes. The character looks along local +Z.
const createInfantry = (() => {
  const issue = {
    cloth: 0x636869,
    pants: 0x636869,
    trim: 0x384244,
    web: 0x6f6960,
    edge: 0x9a927e,
    pad: 0x2f3334,
    rubber: 0x202526,
    metal: 0x444c4d,
    tape: 0xd05b35,
  }
  let { cloth, pants, trim, web, edge, pad, rubber, metal, tape } = issue
  const models = new Map(),
    heads = new Map(),
    fabrics = new Map()
  let serial = 0,
    weaveMap

  // Profiles run upwards. Each ring specifies height, two radii, then
  // optional lateral and forward offsets. Folded fabric has uneven seams.
  function shape(parent, color, rings, power = 1, folds = 0, sides = 14) {
    const pos = [],
      idx = []
    const curve = (n) => Math.sign(n) * Math.abs(n) ** power
    rings.forEach(([y, w, d, x = 0, z = 0], j) => {
      for (let i = 0; i < sides; i++) {
        const a = (Math.PI * 2 * i) / sides
        const ripple = folds * Math.cos(3 * a + j * 0.9) * Math.sin(5 * a - j)
        pos.push(
          x + (w + ripple) * curve(Math.sin(a)),
          y + ripple * 0.6,
          z + (d + ripple) * curve(Math.cos(a)),
        )
        if (j) {
          const u = j * sides + i,
            v = j * sides + ((i + 1) % sides)
          idx.push(u - sides, v - sides, u, v - sides, v, u)
        }
      }
    })
    const top = (rings.length - 1) * sides
    for (let i = 1; i < sides - 1; i++) idx.push(0, i + 1, i, top, top + i, top + i + 1)
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    return mesh(parent, geo, color, 0, 0, 0)
  }
  function panel(g, c, x, y, z, w, h, d) {
    const r = Math.min(0.011, h * 0.19)
    return shape(
      g,
      c,
      [
        [-h / 2, w * 0.43, d * 0.42],
        [-h / 2 + r, w * 0.5, d * 0.5],
        [h / 2 - r, w * 0.5, d * 0.5],
        [h / 2, w * 0.43, d * 0.42],
      ],
      0.4,
      0,
      12,
    )
      .translateX(x)
      .translateY(y)
      .translateZ(z)
  }
  function sleeve(g, a, b, profiles) {
    const axis = b.clone().sub(a)
    const segment = group(g, ...a.toArray())
    segment.quaternion.setFromUnitVectors(V(0, 1, 0), axis.clone().normalize())
    shape(
      segment,
      cloth,
      profiles.map(([h, r]) => [h * axis.length(), r, r * 0.93]),
      0.95,
      0.006,
    )
    return segment
  }
  // vest: 'full' carries plates and pouches, 'soft' only the panel, 'none' is a plain shirt.
  function torso(g, vest = 'full') {
    shape(
      g,
      cloth,
      [
        [0.785, 0.134, 0.088],
        [0.83, 0.176, 0.119],
        [0.9, 0.192, 0.132],
        [0.985, 0.161, 0.114],
        [1.027, 0.184, 0.12],
        [1.06, 0.165, 0.118],
        [1.21, 0.185, 0.13, 0, 0.017],
        [1.34, 0.216, 0.137, 0, 0.029],
        [1.418, 0.228, 0.113, 0, 0.036],
        [1.465, 0.176, 0.1, 0, 0.05],
        [1.505, 0.081, 0.083, 0, 0.065],
      ],
      0.9,
      0.009,
    )
    if (vest !== 'none') shape(
      g,
      trim,
      [
        [1.054, 0.166, 0.129],
        [1.09, 0.187, 0.146],
        [1.34, 0.199, 0.153, 0, 0.035],
        [1.413, 0.17, 0.119, 0, 0.042],
        [1.457, 0.128, 0.09, 0, 0.055],
      ],
      0.65,
    )
    shape(
      g,
      rubber,
      [
        [0.957, 0.179, 0.13],
        [1.021, 0.172, 0.13],
      ],
      0.74,
    )
    panel(g, metal, 0, 0.986, 0.13, 0.077, 0.046, 0.019)
    if (vest === 'none') {
      // Collar, placket and hem.
      shape(g, trim, [
        [1.468, 0.112, 0.094, 0, 0.05],
        [1.5, 0.088, 0.086, 0, 0.06],
        [1.518, 0.074, 0.078, 0, 0.068],
      ])
      shape(g, cloth, [
        [0.94, 0.19, 0.137],
        [0.975, 0.194, 0.139],
        [1.03, 0.183, 0.124],
      ])
      return
    }
    if (vest === 'soft') {
      for (const s of [-1, 1]) panel(g, trim, s * 0.128, 1.42, 0.05, 0.07, 0.05, 0.2)
      return
    }
    panel(g, pad, 0, 1.276, 0.17, 0.31, 0.207, 0.057)
    for (let i = 0; i < 3; i++) box(g, trim, 0, 1.262 + 0.033 * i, 0.199, 0.295, 0.022, 0.008)
    panel(g, tape, 0.025, 1.354, 0.201, 0.123, 0.027, 0.009)
    for (const s of [-1, 1]) {
      const strap = group(g, s * 0.128, 1.37, 0.054)
      strap.rotation.z = s * 0.084
      panel(strap, web, 0, 0, 0.108, 0.063, 0.218, 0.061).rotation.x = -0.3
      panel(strap, trim, 0, 0.097, 0, 0.074, 0.046, 0.204)
      box(strap, metal, 0, -0.024, 0.151, 0.064, 0.035, 0.013)
      box(strap, web, 0, -0.023, 0.158, 0.05, 0.022, 0.007)
      panel(g, trim, s * 0.19, 0.965, -0.013, 0.063, 0.133, 0.113)
      box(g, web, s * 0.218, 0.982, -0.013, 0.014, 0.055, 0.103)
      panel(g, pad, s * 0.123, 1.219, -0.162, 0.096, 0.239, 0.114)
    }
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.092
      panel(g, web, x, 1.137, 0.19, 0.091, 0.165, 0.085)
      panel(g, trim, x, 1.169, 0.231, 0.09, 0.086, 0.02)
      box(g, edge, x, 1.141, 0.242, 0.021, 0.039, 0.006)
    }
    panel(g, trim, 0, 1.245, -0.167, 0.27, 0.415, 0.176)
    panel(g, cloth, 0, 1.212, -0.248, 0.236, 0.238, 0.069)
    for (let i = 0; i < 4; i++) box(g, trim, 0, 1.15 + i * 0.041, -0.285, 0.209, 0.02, 0.01)
    panel(g, rubber, 0.151, 1.328, -0.139, 0.067, 0.202, 0.062)
    rod(g, rubber, V(0.155, 1.425, -0.14), V(0.164, 1.675, -0.183), 0.0045)
    shape(
      g,
      pad,
      [
        [1.401, 0.105, 0.092, 0, 0.048],
        [1.47, 0.104, 0.094, 0, 0.048],
        [1.491, 0.094, 0.083, 0, 0.054],
        [1.51, 0.096, 0.085, 0, 0.058],
        [1.529, 0.075, 0.076, 0, 0.077],
      ],
      1,
      0.006,
    )
  }
  // Texture coordinates are in millimetres on the front of the sculpt.
  // Eyelids, stubble and scars therefore follow the mesh around the cheeks.
  function complexion(style) {
    const atlas = document.createElement('canvas')
    atlas.width = 512
    atlas.height = 640
    const ctx = atlas.getContext('2d')
    ctx.setTransform(2.5, 0, 0, -2.5, 256, 625)
    let seed = 8701 + style
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const paint = (color, path) => {
      ctx.fillStyle = color
      ctx.fill(new Path2D(path))
    }
    function spot(x, y, w, h, color, soft = false) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(w, h)
      const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      fill.addColorStop(0, color)
      fill.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = soft ? fill : color
      ctx.beginPath()
      ctx.arc(0, 0, 1, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    const hair = ['#382c24', '#211e1a', '#484138', '#3b2618'][style]
    ctx.fillStyle = ['#c48e71', '#94634a', '#d19976', '#d2a184'][style]
    ctx.fillRect(-110, -10, 220, 270)
    spot(0, 145, 69, 113, '#ffdeaf6b', true)
    spot(0, 81, 31, 14, '#652e2488', true)
    spot(0, 94, 17, 12, '#ba4b3242', true)
    spot(0, 114, 7, 22, '#ffebc966', true)
    spot(0, 92, 8, 4, '#ffe2b680', true)
    spot(0, 53, 21, 5, '#51332693', true)
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.scale(s, 1)
      spot(67, 89, 25, 103, '#44291fc4', true)
      spot(42, 105, 29, 28, '#b867453e', true)
      spot(48, 110, 24, 13, '#fbddbc42', true)
      spot(33, 129, 32, 20, '#30201ab2', true)
      spot(16, 112, 9, 25, '#652c1d91', true)
      spot(10, 85, 5, 2.2, '#452720')
      paint('#713f3264', 'M17 88 Q29 73 31 56 Q26 74 17 88')
      paint('#623e3280', 'M14 124 Q33 109 50 123 Q36 112 14 124')
      paint('#5a2e2390', 'M15 128 Q29 143 51 130 Q32 140 15 128')
      paint('#ffdfb978', 'M17 123 Q34 114 48 126 Q36 117 17 123')
      paint('#52291ea1', 'M53 121 L65 116 L52 123')
      paint('#361f16a3', 'M10 136 L5 153 L7 140')
      // Narrow eyes with a small wet reflection below the heavy brow.
      const lid = new Path2D('M16 125 Q30 135 47 128 Q45 124 36 123 Q28 122 16 125')
      ctx.fillStyle = style === 1 ? '#af9c8e' : '#c3b8ae'
      ctx.fill(lid)
      ctx.save()
      ctx.clip(lid)
      spot(32, 127, 6.75, 6.75, '#231b17')
      spot(32, 127, 5.4, 5.4, style === 0 ? '#4b5b59' : '#533922')
      spot(32, 127, 3.45, 3.45, '#100f0e')
      spot(32 + s * 2, 128, 0.87, 0.87, '#fffdfa')
      paint('#2c1d1a69', 'M15 124 Q33 132 49 126 L51 135 L16 137 Z')
      ctx.restore()
      paint('#30231e', 'M16 125 Q27 137 51 128 Q29 133 16 125')
      ctx.globalAlpha = 0.78
      paint(hair, 'M10 137 Q12 141 17 142 Q41 152 58 139 Q49 145 34 142 Q14 134 10 137')
      ctx.globalAlpha = 1
      for (let i = 0; i < 88; i++) {
        const x = 11 + rand() * 36,
          y = 136 + (x - 11) * 0.18 + rand() * 5
        ctx.fillStyle = hair + 'a0'
        ctx.fillRect(x, y, 0.68, 2.5)
      }
      paint('#40261999', 'M0 169 Q28 166 44 169 Q28 165 0 169')
      paint('#4a29219a', 'M0 89 L15 82 L0 84')
      // Narrow beard along the jaw, shaped differently for each face.
      const beard = [0.55, 0.92, 0.16, 0][style]
      ctx.globalAlpha = beard
      spot(47, 44, 50, 52, '#252628df', true)
      spot(62, 81, 21, 49, '#232125e8', true)
      spot(0, 35, 51, 24, '#2d2824d4', true)
      spot(12, 75, 18, 6, '#242322c4', true)
      for (let i = 0; i < 10800; i++) {
        const x = rand() * 76,
          y = 20 + rand() * 104
        const top = 43 + 0.65 * x + Math.max(0, x - 51) * 0.8
        const moustache = y < 82 - 0.28 * x && y > 72 - 0.18 * x && x < 29
        if (!moustache && y > top + rand() * 11 - 3) continue
        if (y > 54 && y < 72 && x < 24) continue
        ctx.fillStyle = rand() < 0.12 ? '#c1ac905d' : hair + 'b0'
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(moustache ? 0.63 : -0.23 + rand() * 0.32)
        ctx.fillRect(0, 0, 0.41 + rand() * 0.34, 0.7 + rand() * (style === 1 ? 4 : 2))
        ctx.restore()
      }
      ctx.restore()
    }
    paint('#875244bc', 'M-24 64 Q-4 74 0 70 Q7 74 24 64 Q0 52 -24 64')
    paint('#41201b', 'M-26 63 Q-9 68 0 66 Q10 68 26 63 Q7 65 0 64 L-12 65 Z')
    spot(0, 61, 12, 2, '#ffd6b54e', true)
    if (style === 0) {
      paint('#8a4d4070', 'M-56 160 L-49 133 L-45 123 L-38 98 L-44 124 L-47 133 Z')
      paint('#eeae8969', 'M-56 160 L-47 133 L-40 108 L-46 133 Z')
    }
    paint(
      hair,
      'M-110 75 L-71 72 L-67 157 L-50 184 L-21 181 L-4 185 L34 182 L52 177 L67 150 L71 80 L110 75 L110 260 L-110 260 Z',
    )
    const image = ctx.getImageData(0, 0, 512, 640)
    for (let i = 0; i < image.data.length; i += 4) {
      const n = rand() * 16 - 8
      for (let k = 0; k < 3; k++) image.data[i + k] += n
    }
    ctx.putImageData(image, 0, 0)
    const map = new T.CanvasTexture(atlas)
    map.colorSpace = T.SRGBColorSpace
    return map
  }
  function face(g, style) {
    // Jaw to crown, interpolated width, front and rear skull profiles.
    const levels = [
      [21, 18, 85, 29],
      [24, 30, 94, 13],
      [30, 40, 100, -7],
      [42, 52, 102, -25],
      [55, 58, 99, -42],
      [69, 61, 102, -54],
      [90, 68, 102, -71],
      [112, 76, 105, -87],
      [130, 76, 106, -93],
      [146, 75, 111, -99],
      [165, 78, 105, -99],
      [190, 74, 97, -89],
      [212, 59, 78, -65],
      [228, 35, 49, -40],
      [234, 2, 6, 1],
    ]
    const points = [],
      uv = [],
      idx = []
    let k = 1
    for (let y = 21; y <= 234; y += 3) {
      while (y > levels[k][0]) k++
      const a = levels[k - 1],
        b = levels[k],
        t = (y - a[0]) / (b[0] - a[0])
      const at = (i) => a[i] + (b[i] - a[i]) * t
      for (let i = 0; i < 80; i++) {
        const angle =
          i < 12
            ? -Math.PI + (i * Math.PI) / 24
            : i <= 68
              ? ((i - 40) * Math.PI) / 56
              : Math.PI / 2 + ((i - 68) * Math.PI) / 24
        const x = at(1) * Math.sin(angle) * (style === 1 ? 1.04 : style === 2 ? 0.96 : style === 3 ? 0.94 : 1)
        const u = Math.abs(x),
          front = Math.cos(angle)
        let z = (at(2) + at(3) + (at(2) - at(3)) * front) / 2
        if (front > 0) {
          const bump = (cx, cy, w, h) => Math.exp(-(((u - cx) / w) ** 2 + ((y - cy) / h) ** 2))
          z += 9 * bump(42, 106, 21, 20) - 7 * bump(32, 127, 20, 9) + 4 * bump(33, 141, 22, 8)
          z += 4 * bump(32, 126, 12, 5) - 4 * bump(42, 78, 20, 18)
          z += 14 * bump(0, 112, 10, 26) + 23 * bump(0, 94, 11, 9) + 10 * bump(13, 90, 8, 6)
          z += 4 * bump(29, 80, 13, 13) - 3 * bump(10, 84, 4, 3)
          z +=
            3 * bump(0, 69, 23, 4) +
            3 * bump(0, 62, 20, 4) -
            3 * bump(0, 54, 16, 5) +
            4 * bump(0, 44, 20, 10)
        }
        const n = points.length / 3,
          j = i === 79 ? n - 79 : n + 1
        points.push(x * 0.001, y * 0.001, z * 0.001)
        const skinX = T.MathUtils.lerp(x, Math.sign(x) * 93, T.MathUtils.smoothstep(-front, 0, 0.45))
        uv.push(0.5 + (skinX * 2.5) / 512, (y + 6) / 256)
        if (y > 21) idx.push(n - 80, j - 80, n, j - 80, j, n)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const map = complexion(style)
    // Move the skin above each eye down over the iris. Geometry is shared,
    // while the blink weight is independent for each character.
    const lid = Float32Array.from(points)
    for (let i = 0; i < points.length; i += 3) {
      const x = Math.abs(points[i]) * 1000,
        y = points[i + 1] * 1000
      if (points[i + 2] < 0 || y < 115 || y > 144) continue
      const w = Math.max(0, Math.min(1, (24 - Math.abs(x - 32)) / 9))
      const collapse = Math.min(1, Math.max(0, (y - 122) / 10), (144 - y) / 12)
      lid[i + 1] -= 0.009 * collapse * w
      lid[i + 2] += 0.002 * collapse * w
    }
    geo.morphAttributes.position = [new T.BufferAttribute(lid, 3)]
    const portrait = mesh(
      g,
      geo,
      new T.MeshStandardMaterial({ map, roughness: 0.72, emissiveMap: map, emissive: 0x796657 }),
      0,
      0,
      0,
    )
    portrait.name = 'portrait'
  }
  function buildHead(g, style, gear = ['cap', 'beanie', 'helmet'][style], headset = true) {
    const skin = [0xaa7155, 0x82553d, 0xba8060, 0xbf8b70][style]
    shape(g, [0x79513a, 0x563522, 0x88614a, 0x8f6a55][style], [
      [-0.015, 0.054, 0.051, 0, -0.018],
      [0.032, 0.046, 0.053, 0, -0.014],
      [0.075, 0.047, 0.049, 0, -0.012],
      [0.09, 0.046, 0.044, 0, -0.005],
    ])
    for (const s of [-1, 1]) {
      oval(g, skin, 0.075 * s, 0.111, 0.006, 0.014, 0.033, 0.019)
      oval(g, 0x734938, 0.082 * s, 0.114, 0.013, 0.008, 0.023, 0.012)
    }
    if (gear === 'cap') {
      shape(
        g,
        0x343b39,
        [
          [0.162, 0.088, 0.112],
          [0.176, 0.088, 0.117],
          [0.202, 0.083, 0.112],
          [0.226, 0.071, 0.093],
          [0.242, 0.046, 0.067],
          [0.251, 0.012, 0.015],
        ],
        0.89,
        0.0014,
        36,
      )
      shape(
        g,
        pad,
        [
          [0.159, 0.088, 0.113],
          [0.17, 0.089, 0.116],
        ],
        0.89,
        0,
        36,
      )
      // Curved peak and stitched edge.
      for (let i = -14; i <= 14; i++) {
        const u = i / 14
        const point = (v) => V(0.073 * v, 0.163 - 0.015 * v * v, 0.173 - 0.046 * v * v)
        const b = point(u)
        const a = V(b.x, 0.169 - 0.011 * u * u, 0.082 - 0.027 * u * u)
        const m = panel(g, trim, b.x, (a.y + b.y) / 2, (a.z + b.z) / 2, 0.0059, 0.004, b.distanceTo(a))
        m.rotation.x = 0.068 + 0.08 * u * u
        if (i < 14) rod(g, pad, b, point((i + 1) / 14), 0.0022)
      }
      panel(g, 0x242b2b, 0, 0.194, 0.113, 0.05, 0.029, 0.005).rotation.x = -0.16
      for (let i = -1; i < 2; i++)
        box(g, 0x938a69, i * 0.009, 0.194, 0.116, 0.004, 0.014, 0.002).rotation.z = -0.38
    } else if (gear === 'beanie') {
      shape(
        g,
        0x202629,
        [
          [0.151, 0.088, 0.114],
          [0.185, 0.091, 0.116],
          [0.221, 0.081, 0.099],
          [0.246, 0.049, 0.064],
          [0.258, 0.01, 0.014],
        ],
        1,
        0.002,
        24,
      )
      shape(
        g,
        pad,
        [
          [0.151, 0.093, 0.119],
          [0.183, 0.096, 0.119],
          [0.188, 0.091, 0.115],
        ],
        1,
        0.001,
        24,
      )
    } else if (gear === 'helmet') {
      shape(
        g,
        trim,
        [
          [0.146, 0.1, 0.121],
          [0.16, 0.106, 0.13],
          [0.197, 0.101, 0.122],
          [0.231, 0.083, 0.101],
          [0.251, 0.055, 0.059],
          [0.26, 0.014, 0.02],
        ],
        0.94,
        0.001,
        24,
      )
      shape(g, pad, [
        [0.146, 0.102, 0.123],
        [0.157, 0.107, 0.133],
        [0.164, 0.106, 0.13],
      ])
      panel(g, metal, 0, 0.19, 0.127, 0.045, 0.054, 0.016).rotation.x = -0.25
      box(g, rubber, 0, 0.184, 0.135, 0.031, 0.028, 0.014)
    }
    if (gear === 'none') {
      // Bare head: a cap of hair, down to the collar on style 3.
      const hair = [0x382c24, 0x211e1a, 0x484138, 0x3b2618][style]
      shape(
        g,
        hair,
        [
          [0.172, 0.081, 0.092, 0, -0.012],
          [0.205, 0.078, 0.094, 0, -0.008],
          [0.232, 0.053, 0.067, 0, -0.004],
          [0.242, 0.014, 0.02],
        ],
        0.95,
        0.003,
        24,
      )
      if (style === 3) {
        shape(
          g,
          hair,
          [
            [-0.02, 0.066, 0.03, 0, -0.092],
            [0.05, 0.081, 0.043, 0, -0.078],
            [0.13, 0.086, 0.054, 0, -0.056],
            [0.2, 0.079, 0.055, 0, -0.045],
          ],
          0.9,
          0.004,
          20,
        )
      }
    }
    if (headset) for (const s of [-1, 1]) {
      oval(g, pad, s * 0.083, 0.106, -0.001, 0.021, 0.047, 0.037)
      oval(g, trim, s * 0.097, 0.106, -0.001, 0.012, 0.035, 0.031)
      rod(g, metal, V(s * 0.102, 0.126, 0.021), V(s * 0.085, 0.176, 0.033), 0.004)
      if (gear !== 'helmet') {
        const band = [
          V(s * 0.103, 0.12, 0),
          V(s * 0.093, 0.198, 0),
          V(s * 0.055, 0.242, 0),
          V(0, 0.255, 0),
        ]
        for (let j = 1; j < band.length; j++) rod(g, rubber, band[j - 1], band[j], 0.008)
      }
    }
    if (headset) rod(g, rubber, V(0.106, 0.085, 0.015), V(0.057, 0.057, 0.122), 0.003)
    if (headset) panel(g, metal, 0.051, 0.057, 0.124, 0.021, 0.013, 0.015)
    bakeVehicle(g)
    face(g, style)
  }
  function arms(g, kind = 'rifle') {
    for (const s of [-1, 1]) {
      const shoulder = V(s * 0.211, 1.413, 0.054)
      const elbow = s < 0 ? V(-0.298, 1.16, 0.207) : V(0.197, 1.199, 0.278)
      const wrist = s < 0 ? V(-0.117, 1.349, 0.35) : V(-0.066, 1.39, 0.57)
      const arm = sleeve(g, shoulder, elbow, [
        [-0.24, 0.042],
        [-0.15, 0.081],
        [0, 0.099],
        [0.24, 0.101],
        [0.42, 0.091],
        [0.51, 0.094],
        [0.66, 0.081],
        [0.74, 0.087],
        [0.86, 0.075],
        [1, 0.078],
        [1.12, 0.047],
      ])
      shape(
        arm,
        tape,
        [
          [0.087, 0.104, 0.097],
          [0.128, 0.1, 0.094],
        ],
        0.97,
        0.002,
      )
      shape(arm, pad, [
        [0.249, 0.084, 0.08],
        [0.278, 0.086, 0.08],
        [0.32, 0.071, 0.065],
      ])
      const fore = sleeve(g, elbow, wrist, [
        [-0.08, 0.045],
        [0, 0.077],
        [0.17, 0.08],
        [0.245, 0.069],
        [0.36, 0.074],
        [0.66, 0.059],
        [0.777, 0.061],
        [0.83, 0.05],
        [0.93, 0.055],
        [1, 0.046],
      ])
      const end = elbow.distanceTo(wrist)
      shape(fore, trim, [
        [end - 0.031, 0.052, 0.051],
        [end, 0.049, 0.046],
      ])
      const hand = group(g, -0.096, s < 0 ? 1.366 : 1.414, s < 0 ? 0.394 : 0.608)
      panel(hand, pad, 0, 0, 0, 0.089, 0.095, 0.093)
      if (s > 0) {
        hand.rotation.x = -1.28
        oval(hand, pad, 0.042, -0.012, 0.032, 0.021, 0.047, 0.036)
        oval(hand, trim, 0.041, -0.023, 0.061, 0.016, 0.034, 0.018)
      }
      for (let i = 0; i < 4; i++)
        panel(hand, rubber, -0.009, 0.033 - i * 0.021, 0.033, 0.08, 0.02, 0.039)
      panel(hand, trim, 0.036, 0.022, 0.006, 0.029, 0.044, 0.079).rotation.x = 0.41
    }
    longGun(g, kind)
  }
  function longGun(g, kind) {
    const gun = group(g, -0.096, 1.455, 0)
    if (kind === 'shotgun') {
      panel(gun, 0x4c3626, 0, -0.03, 0.21, 0.05, 0.108, 0.2)
      box(gun, metal, 0, 0, 0.41, 0.055, 0.082, 0.24)
      box(gun, 0x4c3626, 0, -0.068, 0.36, 0.04, 0.105, 0.05).rotation.x = -0.25
      rod(gun, metal, V(0, 0.02, 0.5), V(0, 0.02, 0.94), 0.018)
      rod(gun, rubber, V(0, -0.022, 0.5), V(0, -0.022, 0.86), 0.017)
      panel(gun, 0x4c3626, 0, -0.018, 0.65, 0.064, 0.06, 0.18)
      for (let i = 0; i < 6; i++) box(gun, rubber, 0, -0.018, 0.585 + i * 0.026, 0.066, 0.05, 0.008)
      oval(gun, edge, 0, 0.044, 0.925, 0.005, 0.005, 0.005)
      return
    }
    panel(gun, rubber, 0, -0.023, 0.206, 0.055, 0.113, 0.193)
    box(gun, metal, 0, 0, 0.42, 0.064, 0.089, 0.258)
    box(gun, rubber, 0, -0.071, 0.389, 0.043, 0.119, 0.053).rotation.x = -0.19
    box(gun, pad, 0, -0.108, 0.488, 0.045, 0.165, 0.077).rotation.x = 0.206
    panel(gun, trim, 0, 0, 0.649, 0.076, 0.079, 0.209)
    for (let i = 0; i < 7; i++) box(gun, rubber, 0, 0.013, 0.562 + i * 0.027, 0.078, 0.016, 0.014)
    box(gun, rubber, 0, 0.049, 0.522, 0.036, 0.014, 0.42)
    box(gun, pad, 0, 0.073, 0.445, 0.047, 0.049, 0.083)
    rod(gun, rubber, V(0, 0.095, 0.386), V(0, 0.095, 0.498), 0.036)
    rod(gun, vehicleGlass, V(0, 0.095, 0.497), V(0, 0.095, 0.5), 0.026)
    rod(gun, metal, V(0, 0, 0.754), V(0, 0, 0.914), 0.015)
    rod(gun, rubber, V(0, 0, 0.875), V(0, 0, 0.941), 0.026)
    box(gun, rubber, 0, 0.058, 0.724, 0.018, 0.05, 0.018)
  }
  // Jointed arms for anyone not holding a long gun. Every segment runs up its own +Y.
  function looseArm(upper, fore, hand, s, gloves) {
    shape(
      upper,
      cloth,
      [
        [-0.05, 0.045, 0.045],
        [-0.02, 0.08, 0.076],
        [0.05, 0.089, 0.084],
        [0.13, 0.079, 0.075],
        [0.2, 0.071, 0.068],
        [0.29, 0.066, 0.064],
        [0.315, 0.045, 0.045],
      ],
      0.95,
      0.004,
    )
    shape(
      fore,
      cloth,
      [
        [-0.02, 0.05, 0.05],
        [0.02, 0.064, 0.062],
        [0.1, 0.06, 0.058],
        [0.2, 0.048, 0.047],
        [0.25, 0.046, 0.045],
      ],
      0.95,
      0.003,
    )
    const skin = gloves ? pad : 0xb27c62
    shape(fore, gloves ? trim : cloth, [
      [0.232, 0.047, 0.046],
      [0.256, 0.045, 0.044],
    ])
    shape(hand, skin, [
      [-0.012, 0.031, 0.026],
      [0.03, 0.042, 0.026],
      [0.075, 0.044, 0.024],
      [0.09, 0.036, 0.02],
    ])
    for (let i = 0; i < 4; i++)
      rod(hand, skin, V(-0.03 + i * 0.02, 0.075, 0), V(-0.032 + i * 0.021, 0.142 - Math.abs(i - 1.4) * 0.011, 0.018), 0.0095)
    rod(hand, skin, V(-s * 0.034, 0.02, 0.006), V(-s * 0.062, 0.075, 0.026), 0.012)
  }
  // Compact pistol in the same finish as the rifle; the muzzle points along +Z.
  function sidearm(g) {
    panel(g, metal, 0, 0.03, 0.055, 0.031, 0.036, 0.2)
    panel(g, rubber, 0, 0.006, 0.05, 0.029, 0.022, 0.17)
    box(g, rubber, 0, -0.045, -0.018, 0.03, 0.105, 0.05).rotation.x = 0.2
    for (let i = 0; i < 5; i++) box(g, rubber, 0, 0.03, -0.035 + i * 0.008, 0.033, 0.028, 0.003)
    box(g, edge, 0, 0.051, 0.14, 0.005, 0.008, 0.008)
  }
  function leg(thigh, calf, foot, s, plain) {
    const cloth = pants
    shape(
      thigh,
      cloth,
      [
        [-0.459, 0.063, 0.058],
        [-0.397, 0.084, 0.085],
        [-0.362, 0.08, 0.085],
        [-0.329, 0.091, 0.096],
        [-0.293, 0.088, 0.093],
        [-0.239, 0.096, 0.11],
        [-0.197, 0.097, 0.108],
        [-0.106, 0.101, 0.126],
        [-0.034, 0.103, 0.124],
        [0.052, 0.081, 0.095],
      ],
      0.94,
      0.007,
    )
    if (!plain) panel(thigh, trim, s * 0.088, -0.205, 0.015, 0.059, 0.162, 0.141)
    if (!plain) panel(thigh, web, s * 0.113, -0.172, 0.016, 0.02, 0.066, 0.143)
    if (!plain) panel(thigh, pad, 0, -0.393, 0.071, 0.144, 0.168, 0.076)
    if (!plain) panel(thigh, trim, 0, -0.391, 0.106, 0.113, 0.119, 0.042)
    shape(
      calf,
      cloth,
      [
        [-0.351, 0.055, 0.058],
        [-0.315, 0.073, 0.069],
        [-0.294, 0.065, 0.069],
        [-0.268, 0.075, 0.072],
        [-0.23, 0.071, 0.074, 0, -0.012],
        [-0.16, 0.08, 0.082, 0, -0.014],
        [-0.103, 0.082, 0.082],
        [-0.064, 0.072, 0.081],
        [-0.03, 0.079, 0.085],
        [0.024, 0.077, 0.079],
      ],
      0.97,
      0.006,
    )
    shape(calf, pad, [
      [-0.084, 0.082, 0.087],
      [-0.059, 0.081, 0.086],
    ])
    shape(
      calf,
      pad,
      [
        [-0.436, 0.061, 0.062],
        [-0.384, 0.066, 0.075],
        [-0.293, 0.074, 0.08],
        [-0.275, 0.08, 0.082],
      ],
      0.8,
    )
    shape(
      calf,
      rubber,
      [
        [-0.3, 0.079, 0.084],
        [-0.28, 0.081, 0.085],
      ],
      0.8,
    )
    shape(
      foot,
      rubber,
      [
        [-0.09, 0.068, 0.15, 0, 0.052],
        [-0.069, 0.074, 0.152, 0, 0.052],
        [-0.053, 0.074, 0.152, 0, 0.052],
      ],
      0.65,
    )
    shape(
      foot,
      pad,
      [
        [-0.055, 0.072, 0.151, 0, 0.052],
        [-0.017, 0.07, 0.144, 0, 0.049],
        [0.008, 0.066, 0.124, 0, 0.032],
        [0.038, 0.064, 0.097, 0, 0.014],
        [0.073, 0.064, 0.079],
      ],
      0.69,
      0.002,
    )
    for (let i = 0; i < 3; i++)
      box(foot, trim, 0, 0.017 + i * 0.016, 0.139 - i * 0.021, 0.074, 0.009, 0.018)
    for (let i = 0; i < 3; i++) box(calf, trim, 0, -0.351 + i * 0.016, 0.074, 0.071, 0.009, 0.015)
  }
  function contactShadow(root) {
    const geo = new T.PlaneGeometry(1.12, 1.31, 12, 12)
    const colors = []
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const radius = Math.hypot(uv.getX(i) - 0.5, uv.getY(i) - 0.5) * 2
      colors.push(0.007, 0.012, 0.016, 0.72 * Math.max(0, 1 - radius * radius) ** 3)
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
    const mat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
    mesh(root, geo, mat, 0, 0.009, 0.035).rotation.x = -Math.PI / 2
  }
  function weave() {
    if (weaveMap) return weaveMap
    // Mipmapped mottling on the cloth. Project from local positions once,
    // so fabric markings stay fixed while individual parts articulate.
    const data = new Uint8Array(128 * 128 * 4)
    let seed = 721
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const noise = Array.from({ length: 32 * 32 }, random)
    for (let i = 0; i < 128 * 128; i++) {
      const x = i % 128,
        y = i >> 7
      const n = noise[(x >> 2) + 32 * (y >> 2)] + noise[(x >> 4) + 32 * (y >> 4)] * 0.85
      const value = 238 - random() * 27 - (n < 0.49 ? 77 : n > 1.3 ? 40 : 0)
      data.set([value, value, value, 255], i * 4)
    }
    data.set([255, 255, 255, 255], 0)
    weaveMap = new T.DataTexture(data, 128, 128)
    weaveMap.wrapS = weaveMap.wrapT = T.RepeatWrapping
    weaveMap.generateMipmaps = true
    weaveMap.minFilter = T.LinearMipMapLinearFilter
    weaveMap.magFilter = T.LinearFilter
    weaveMap.needsUpdate = true
    return weaveMap
  }
  function build({ vest = 'full', gun = 'rifle', plain = false, loose = false, palette } = {}) {
    ;({ cloth, pants, trim, web, edge, pad, rubber, metal, tape } = { ...issue, ...palette })
    const root = new T.Group()
    contactShadow(root)
    const fabric = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, map: weave() })
    function part(parent, name, x = 0, y = 0, z = 0) {
      const node = group(parent, x, y, z)
      node.name = name
      return node
    }
    function bake(node, offset = 0) {
      const joints = node.children.filter((child) => child.name)
      for (const child of joints) child.removeFromParent()
      bakeVehicle(node)
      for (const m of node.children) {
        if (!m.isMesh) continue
        m.geometry.translate(0, -offset, 0)
        const { position, color } = m.geometry.attributes
        if (!color) continue
        const uv = []
        for (let i = 0; i < position.count; i++) {
          const x = position.getX(i),
            y = position.getY(i),
            z = position.getZ(i)
          if (!plain && color.getY(i) > 0.048 && color.getX(i) < 0.35)
            uv.push((x + 0.7 * z) * 1.4, (y + 0.4 * z) * 1.4)
          else uv.push(0.5 / 128, 0.5 / 128)
        }
        m.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
        m.material = fabric
      }
      for (const child of joints) node.add(child)
    }
    const hips = part(root, 'hips', 0, 0.894, 0)
    const body = part(hips, 'body')
    torso(body, vest)
    bake(body, 0.9)
    part(body, 'head', -0.014, 0.611, 0.073)
    const hands = part(body, 'arms', 0, 0.51, 0)
    arms(hands, gun)
    bake(hands, 1.41)
    const flash = oval(
      hands,
      new T.MeshBasicMaterial({ color: 0xffdb86 }),
      -0.096,
      0.045,
      0.988,
      0.055,
      0.051,
      0.101,
    )
    flash.name = 'flash'
    flash.visible = false
    for (const s of [-1, 1]) {
      const thigh = part(hips, 'thigh' + s, s * 0.105, 0, 0)
      const calf = part(thigh, 'calf' + s, 0, -0.414, 0)
      const foot = part(calf, 'foot' + s, 0, -0.414, 0)
      leg(thigh, calf, foot, s, plain)
      bake(foot)
      bake(calf)
      bake(thigh)
      if (!loose) continue
      const upper = part(body, 'upper' + s),
        fore = part(body, 'fore' + s),
        hand = part(fore, 'hand' + s, 0, 0.255, 0)
      looseArm(upper, fore, hand, s, vest === 'full')
      bake(hand)
      bake(fore)
      bake(upper)
    }
    if (loose) {
      const pistol = part(body, 'pistol')
      sidearm(pistol)
      bake(pistol)
      const spark = oval(pistol, flash.material, 0, 0.03, 0.2, 0.035, 0.033, 0.07)
      spark.name = 'spark'
      spark.visible = false
    }
    ;({ cloth, pants, trim, web, edge, pad, rubber, metal, tape } = issue)
    return root
  }
  // Without an outfit this is Breakwater's own soldier. An outfit is
  // { key, vest, gun, plain, loose, palette, style, gear, headset, shade }.
  function createInfantry(world, outfit = {}) {
    const key = outfit.key ?? ''
    if (!models.has(key)) models.set(key, build(outfit))
    const g = models.get(key).clone()
    const index = serial++,
      style = outfit.style ?? index % 3,
      look = [style, outfit.gear, outfit.headset].join()
    if (!heads.has(look)) {
      heads.set(look, new T.Group())
      buildHead(heads.get(look), style, outfit.gear, outfit.headset)
    }
    const shade = outfit.shade ?? (index + Math.floor(index / 3)) % 3
    g.traverse((m) => {
      if (!m.isMesh || !m.material.map || !m.material.vertexColors) return
      if (!fabrics.has(shade)) {
        fabrics.set(shade, m.material.clone())
        fabrics.get(shade).color.setHex([0xffffff, 0xd7dffe, 0xffe0b0][shade])
      }
      m.material = fabrics.get(shade)
    })
    g.scale.set([1, 0.95, 1.04, 0.92][style], 1 + (index % 5) * 0.009 - 0.017, 1)
    world.add(g)
    const part = (name) => g.getObjectByName(name)
    const hips = part('hips'),
      body = part('body'),
      head = part('head'),
      arms = part('arms'),
      flash = part('flash')
    head.add(heads.get(look).clone())
    head.scale.set(1.12, 1.09, 1.07)
    const portrait = part('portrait')
    const legs = [part('thigh-1'), part('thigh1')]
    const calves = [part('calf-1'), part('calf1')]
    const feet = [part('foot-1'), part('foot1')]
    let forward = 0,
      lateral = 0,
      lastAge = 0,
      cycle = index * 0.31,
      pitch = 0,
      kick = 0,
      lastYaw = 0,
      lag = 0,
      fired = false
    const damp = T.MathUtils.damp
    function animate(walk, age, movement) {
      if (age < lastAge) {
        forward = lateral = pitch = kick = lag = lastAge = 0
        lastYaw = g.rotation.y
        fired = false
      }
      const dt = Math.min(0.1, Math.max(0, age - lastAge))
      lastAge = age
      forward = damp(forward, movement?.forward ?? (walk ? 2 : 0), 15, dt)
      lateral = damp(lateral, movement?.side ?? 0, 15, dt)
      const hit = movement?.hit ?? 0,
        crouch = movement?.crouch ?? 0
      pitch = damp(pitch, T.MathUtils.clamp(movement?.aimPitch ?? 0, -0.52, 0.45), 12, dt)
      const turn = g.rotation.y - lastYaw
      lastYaw = g.rotation.y
      lag = damp(
        T.MathUtils.clamp(lag + Math.atan2(Math.sin(turn), Math.cos(turn)), -0.42, 0.42),
        0,
        9,
        dt,
      )
      kick = flash.visible && !fired ? 1 : kick * Math.exp(-16 * dt)
      fired = flash.visible
      const speed = Math.hypot(forward, lateral)
      const motion = Math.min(1, speed / 1.2)
      const cadence = 1.12 + Math.min(speed, 5) * 0.29
      cycle = (cycle + dt * cadence * motion) % 1
      const phase = cycle * Math.PI * 2
      const stride = Math.sin(phase) * motion
      const breath = Math.sin(age * (2.35 + 0.13 * style) + index)
      const readiness = (1 - motion) * (0.5 + 0.5 * Math.cos(age * 1.4 + index))
      const lean = T.MathUtils.clamp(lateral * 0.044, -0.16, 0.16)
      hips.position.y =
        0.888 -
        0.064 * motion +
        0.032 * stride * stride -
        0.038 * readiness -
        0.047 * hit -
        0.41 * crouch
      hips.position.x = -0.026 * stride + 0.013 * readiness * breath
      hips.rotation.y = 0.078 * stride + lean - 0.54 * lag
      body.rotation.y = -0.12 * stride - lean + 0.18 * lag + hit * 0.12
      body.rotation.x = 0.054 + 0.09 * motion + 0.012 * breath - 0.12 * hit - 0.022 * kick + 0.24 * crouch
      body.rotation.z = 0.041 * stride + 0.025 * readiness - lean + 0.11 * hit
      const look = movement ? 0.032 * breath : 0.23 * Math.sin(age * 0.93 + index)
      head.rotation.set(
        -0.78 * pitch - body.rotation.x + 0.04 + 0.023 * breath - 0.12 * hit,
        look + 0.044 * stride + 0.34 * lag,
        -0.047 - 0.018 * stride - body.rotation.z * 0.76,
      )
      const blink = (age + 0.7 * index) % (3.7 + 0.34 * style)
      portrait.morphTargetInfluences[0] = Math.max(hit, 1 - Math.abs(blink - 2.46) / 0.087)
      arms.rotation.x =
        -pitch - body.rotation.x + 0.036 * motion * Math.sin(phase * 2) - 0.09 * kick + 0.25 * hit
      arms.rotation.y = 0.043 * stride + 0.045 * hit
      arms.rotation.z = -body.rotation.z * 0.48
      arms.position.y = 0.51 + 0.008 * breath + 0.009 * motion * Math.sin(phase * 2)
      arms.position.z = -0.035 * kick
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1
        // The planted boot travels back at body speed. A cubic swing returns
        // it to the front. Solve both joints for diagonal and backward steps.
        const t = (cycle + i * 0.5) % 1
        const swing = Math.max(0, t * 2 - 1)
        const step = t <= 0.5 ? 1 - 4 * t : 2 * T.MathUtils.smoothstep(swing, 0, 1) - 1
        const lift = Math.sin(swing * Math.PI) * motion
        const reach = (step * 0.25) / cadence
        const z = T.MathUtils.clamp(forward * reach, -0.31, 0.31) + side * (0.078 - 0.05 * motion)
        const x = side * 0.045 + T.MathUtils.clamp(lateral * reach, -0.108, 0.108)
        const height = hips.position.y - 0.09 - 0.158 * lift
        const bend = Math.acos(Math.min(1, Math.hypot(height, z, x) / 0.828))
        const line = -Math.atan2(z, Math.hypot(height, x))
        const roll = Math.atan2(x, height)
        legs[i].rotation.set(line - bend, 0, roll, 'ZXY')
        calves[i].rotation.x = 2 * bend
        feet[i].rotation.set(-line - bend + 0.32 * lift, side * 0.1, -roll, 'XZY')
      }
    }
    g.visible = false
    animate(0, 0)
    return { g, p: g.position, legs, calves, feet, hips, body, head, arms, flash, part, animate }
  }
  // Someone who has just been hit for the last time: a copy that buckles at the knees and goes
  // over the way the round pushed. The original can be hidden and reused straight away.
  createInfantry.fall = (figure, forward) => {
    const g = figure.g.clone(),
      part = (name) => g.getObjectByName(name),
      hips = part('hips'),
      body = part('body'),
      head = part('head'),
      ease = (t) => (t = Math.min(1, Math.max(0, t))) * t * (3 - 2 * t),
      way = forward ? 1 : -1,
      twist = Math.random() - 0.5,
      lead = twist > 0 ? 1 : -1
    let age = 0
    part('flash').visible = false
    g.visible = true
    figure.g.parent.add(g)
    return {
      g,
      update(dt) {
        if (age > 1.2) return
        age += dt
        const buckle = ease(age / 0.3),
          topple = ease((age - 0.16) / 0.46),
          slack = buckle * (1 - topple)
        hips.position.y = 0.88 - 0.37 * buckle - 0.36 * topple
        hips.position.z = way * 0.24 * topple
        hips.rotation.set(way * 1.52 * topple, twist * 0.5 * topple, twist * 0.55 * topple)
        body.rotation.set(way * 0.07 * topple, twist * 0.3 * topple, twist * 0.2 * topple)
        head.rotation.set((forward ? -0.2 : 0.12) * topple, twist * topple, twist * 0.6 * topple)
        for (const s of [-1, 1]) {
          const bend = s === lead ? 0.75 : 0.16
          part('thigh' + s).rotation.set(
            -0.75 * slack - (forward ? -bend * 0.1 : bend * 0.7) * topple,
            0,
            s * (0.1 + 0.12 * topple) * buckle,
          )
          part('calf' + s).rotation.x = 1.5 * slack + bend * topple
          part('foot' + s).rotation.x = 0.55 * topple
        }
      },
    }
  }
  // Loose copies of the long guns, for one that has been dropped.
  createInfantry.weapon = (kind) => {
    const g = new T.Group()
    if (kind === 'pistol') sidearm(g)
    else longGun(g, kind)
    bakeVehicle(g)
    for (const m of g.children)
      if (m.isMesh && kind !== 'pistol') m.geometry.translate(0.096, -1.455, -0.45)
    return g
  }
  return createInfantry
})()
