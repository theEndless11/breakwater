// One draw call for a pool of short, camera-facing trails. Impacts and
// damage are resolved independently of these visual travel times.
function createTracers(world, flight = false) {
  const capacity = 48
  const pool = Array.from({ length: capacity }, () => ({
    start: new T.Vector3(),
    delta: new T.Vector3(),
    age: 0,
    duration: 0,
    tail: 0,
    enemy: false,
  }))
  const geo = new T.InstancedBufferGeometry()
  geo.setIndex([0, 1, 2, 2, 3, 0])
  geo.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
  const stream = (name, width) => {
    const attr = new T.InstancedBufferAttribute(new Float32Array(capacity * width), width)
    attr.setUsage(T.DynamicDrawUsage)
    geo.setAttribute(name, attr)
    return attr
  }
  const rear = stream('rear', 3),
    front = stream('front', 3),
    style = stream('style', 2)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { sizeScale: { value: flight ? 8 : 1 } },
    vertexShader: `
      attribute vec3 rear, front;
      attribute vec2 style;
      uniform float sizeScale;
      varying vec3 local;
      varying vec2 light;
      void main() {
        vec3 a = (modelViewMatrix * vec4(rear, 1.)).xyz;
        vec3 b = (modelViewMatrix * vec4(front, 1.)).xyz;
        // Clip incoming shots before projection to prevent an eye-plane
        // crossing from drawing a line across the entire viewport.
        float clipZ = -.14 * sizeScale;
        if (max(-a.z,-b.z) <= -clipZ) {
          gl_Position = vec4(2., 2., 2., 1.);
          local = vec3(0.);
          light = vec2(0.);
          return;
        }
        if (a.z > clipZ) a = mix(a,b,(clipZ-a.z)/(b.z-a.z));
        if (b.z > clipZ) b = mix(b,a,(clipZ-b.z)/(a.z-b.z));
        vec4 ca = projectionMatrix * vec4(a,1.);
        vec4 cb = projectionMatrix * vec4(b,1.);
        vec3 pa = ca.xyz/ca.w, pb = cb.xyz/cb.w;
        float aspect = projectionMatrix[1][1]/projectionMatrix[0][0];
        vec2 path = (pb.xy-pa.xy)*vec2(aspect, 1.);
        float span = length(path);
        vec2 dir = span < .00001 ? vec2(1.,0.) : path/span;
        vec2 normal = vec2(-dir.y,dir.x);
        // Angular minimum width keeps distant rounds visible at low resolution.
        float radius = clamp(.057 * sizeScale * projectionMatrix[1][1]/cb.w, .011, .024);
        vec2 axis = vec2(mix(-radius,span+radius,position.x),position.y*radius);
        vec2 pos = pa.xy + (dir*axis.x+normal*axis.y)/vec2(aspect,1.);
        gl_Position = vec4(pos, mix(pa.z,pb.z,position.x), 1.);
        local = vec3(axis,span)/radius;
        light = vec2(style.x,style.y*smoothstep(.14,.67,cb.w/sizeScale));
      }`,
    fragmentShader: `
      varying vec3 local;
      varying vec2 light;
      void main(){
        float x=local.x, y=local.y, endPos=local.z;
        vec2 head=vec2(x-endPos,y);
        float d2=dot(head,head);
        float t=clamp(x/max(.001,endPos),0.,1.);
        float width=mix(.32,1.,t);
        float crossSection=y*y/(width*width);
        float trail=t*t*(1.-smoothstep(endPos,endPos+.13,x))*smoothstep(0.,.5,endPos);
        float filament=trail*exp(-48.*crossSection);
        float bloom=trail*exp(-6.*crossSection);
        vec3 tint=mix(vec3(1.,.63,.17),vec3(1.,.20,.058),light.x);
        vec3 whiteHot=vec3(1.,.94,.72);
        vec3 color=whiteHot*(1.65*exp(-50.*d2)+.72*filament);
        color+=tint*(.83*exp(-7.*d2)+.28*bloom+.6*filament);
        gl_FragColor=vec4(color*light.y,1.);
      }`,
  })
  const ribbons = new T.Mesh(geo, material)
  ribbons.frustumCulled = false
  ribbons.renderOrder = 2
  world.add(ribbons)
  let count = 0
  function reset() {
    count = geo.instanceCount = 0
    ribbons.visible = false
  }
  reset()
  function fire(from, to, enemy = false) {
    const length = from.distanceTo(to)
    if (length < 0.03) return
    const a = pool[Math.min(count, capacity - 1)]
    if (count < capacity) count++
    a.start.copy(from)
    a.delta.subVectors(to, from)
    a.enemy = enemy
    a.duration = flight
      ? Math.min(0.19, 0.085 + length * 0.00021)
      : Math.min(0.115, 0.043 + length * 0.0014)
    a.tail = Math.min(0.58, (flight ? 70 : 9) / length)
    a.age = a.duration * Math.min(a.tail * 0.78, 0.15)
  }
  const point = new T.Vector3()
  function update(dt) {
    if (!count && !ribbons.visible) return
    for (let i = 0; i < count; ) {
      const a = pool[i]
      const t = a.age / a.duration
      if (t >= 1 + a.tail) {
        pool[i] = pool[--count]
        pool[count] = a
        continue
      }
      point.copy(a.start).addScaledVector(a.delta, Math.max(0, t - a.tail))
      rear.setXYZ(i, point.x, point.y, point.z)
      point.copy(a.start).addScaledVector(a.delta, Math.min(1, t))
      front.setXYZ(i, point.x, point.y, point.z)
      style.setXY(i, Number(a.enemy), Math.min(1, (1 + a.tail - t) / a.tail))
      a.age += dt
      i++
    }
    ribbons.visible = count > 0
    geo.instanceCount = count
    rear.needsUpdate = front.needsUpdate = style.needsUpdate = true
  }
  return { fire, update, reset }
}
