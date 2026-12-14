import {
  BufferGeometry,
  CapsuleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  DoubleSide,
  type Material,
  type Object3D,
} from 'three'

// A softbox, warm bounce from the floor and a broad rim light, all in view space.
// The palette is specified in sRGB so the fruit keeps its reds in the shadows.
function vinyl(shade: number, mid: number, light: number, shine = 0.1, fruit = false) {
  const rgb = (hex: number) => new Color(hex).convertLinearToSRGB()
  return new ShaderMaterial({
    uniforms: {
      shade: { value: rgb(shade) },
      mid: { value: rgb(mid) },
      light: { value: rgb(light) },
      shine: { value: shine },
    },
    defines: fruit ? { FRUIT: 1 } : {},
    vertexShader: `
      varying vec3 n;
      varying vec3 pos;
      void main() {
        n = normalMatrix * normal;
        pos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 n;
      varying vec3 pos;
      uniform vec3 shade, mid, light;
      uniform float shine;
      void main() {
        vec3 N = normalize(n);
        float key = dot(N, vec3(-.52,.79,.32));
        float a = smoothstep(-.82,.48,key);
        float b = smoothstep(.02,1.22,key);
        vec3 c = mix(mix(shade,mid,a),light,b);
        float edge = pow(1.-clamp(N.z,0.,1.), 3.);
        c += .34*edge*(.7+.3*N.x)*vec3(1.,.80,.62);
        c += pow(max(-N.y,0.),4.) * vec3(.27,.18,.10);
        float s = max(dot(N,normalize(vec3(-.52,.72,.69))),0.);
        float glint = pow(s,12.)*.46 + pow(s,89.)*.58;
        glint += .64*pow(max(dot(N,normalize(vec3(.86,.43,.25))),0.),14.);
        c = mix(c,vec3(1.,.985,.93),shine*glint);
        #ifdef FRUIT
          float cap = 1.-smoothstep(.08,.95,length(vec3(pos.x-.045,pos.z,1.-pos.y)));
          float lobes = .6+.4*cos(5.*atan(pos.x,pos.z)+.1);
          c *= 1.-vec3(.56,.88,.79)*cap*(.48+.52*lobes);
          float contact = length((pos.xz - vec2(.155,.47))/vec2(.285,.39));
          c *= 1.-.29*(1.-smoothstep(.46,1.29,contact))*smoothstep(.61,.84,pos.y);
          float gloss = smoothstep(.99,.995,s);
          c=mix(c,vec3(1.,.953,.865),.32*gloss+.06*pow(s,23.));
          vec2 uv=vec2(abs(pos.x),pos.y);
          float cheek=length((uv-vec2(.65,-.115))/vec2(.166,.094));
          float blush=(1.-smoothstep(.16,1.8,cheek))*.38+(1.-smoothstep(.85,1.04,cheek))*.62;
          c=mix(c,vec3(1.,.61,.55),.87*blush*smoothstep(.35,.65,pos.z));
        #endif
        gl_FragColor = vec4(c,1.);
      }
    `,
  })
}

function group(parent: Object3D, x = 0, y = 0, z = 0) {
  const item = new Group()
  item.position.set(x, y, z)
  parent.add(item)
  return item
}
function part(parent: Object3D, geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geo, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
const round = new SphereGeometry(1, 24, 16)
const tiny = new SphereGeometry(1, 12, 8)
function oval(
  parent: Object3D,
  mat: Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mesh = part(parent, w < 0.04 ? tiny : round, mat, x, y, z)
  mesh.scale.set(w, h, d)
  return mesh
}

function tomato() {
  const geo = new SphereGeometry(1, 64, 44)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const lobes = Math.cos(5 * Math.atan2(x, z) + 0.1)
    const r = (1 + 0.075 * y * y - 0.045 * y) * (1 + 0.018 * lobes * (0.2 + 1.4 * y * y))
    const dents = -0.125 * Math.pow(y, 19) + 0.042 * lobes * y ** 3 * (1 - y * y)
    p.setXYZ(i, 1.225 * r * x, 1.045 * y + dents, 1.06 * r * z)
  }
  geo.computeVertexNormals()
  return geo
}

// Each leaf is a closed, folded blade. The tips curve back toward the skin.
function leaf(length: number, width: number, lift: number, bend: number) {
  const geometry = new BufferGeometry()
  const points: number[] = [],
    indices: number[] = []
  const n = 18,
    m = 14
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const radius = Math.pow(Math.sin(Math.PI * t), 0.59) * (1.22 - 0.55 * t)
    for (let j = 0; j < m; j++) {
      const a = (2 * Math.PI * j) / m
      const u = Math.cos(a)
      const x = width * radius * u + bend * t * t
      const y =
        lift * Math.sin(Math.PI * t * 0.98) -
        0.22 * t * t +
        radius * (0.091 * Math.sin(a) - 0.068 * u * u)
      points.push(x, y, length * t)
      if (i < n) {
        const a = i * m + j,
          b = i * m + ((j + 1) % m)
        indices.push(a, b, a + m, a + m, b, b + m)
      }
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function foliage(parent: Object3D) {
  const crown = group(parent, 0, 0.936, 0)
  const greens = [vinyl(0x174915, 0x4c9a1f, 0x9eda3a, 0.16), vinyl(0x0d3518, 0x398923, 0x84c02a, 0.17)]
  for (const [i, angle] of [0.16, 1.4, 2.52, 3.8, 5].entries()) {
    const blade = part(
      crown,
      leaf(i === 0 ? 0.73 : 0.88, 0.27, i === 0 ? 0.14 : 0.24, i % 2 ? -0.132 : 0.068),
      greens[i % 2],
    )
    blade.rotation.y = angle
    blade.rotation.x = i === 0 ? 0 : -0.24
  }
  const stalk = group(crown, 0, 0.05, 0)
  stalk.rotation.z = 0.36
  part(stalk, new CapsuleGeometry(0.097, 0.255, 6, 16), greens[1], 0, 0.155, 0)
  return crown
}

const ink = vinyl(0x160b13, 0x20121a, 0x483033, 0.16)
const glimmer = new MeshBasicMaterial({ color: 0xfffdf7 })
const mouthInk = new MeshBasicMaterial({ color: 0x321321, side: DoubleSide })
function eye(parent: Object3D, side: number) {
  const base = group(parent, side * 0.437, 0.082, 1.011)
  base.rotation.y = side * 0.305
  const iris = group(base)
  oval(iris, ink, 0, 0, 0, 0.109, 0.154, 0.057)
  oval(iris, glimmer, -0.028, 0.052, 0.049, 0.028, 0.031, 0.011)
  oval(iris, glimmer, 0.026, -0.036, 0.053, 0.011, 0.011, 0.007)
  const arc = group(base)
  const shape = new Shape()
  shape.moveTo(-0.122, -0.015)
  shape.bezierCurveTo(-0.087, 0.127, 0.087, 0.127, 0.122, -0.015)
  shape.bezierCurveTo(0.13, -0.053, 0.091, -0.069, 0.07, -0.032)
  shape.quadraticCurveTo(0, 0.086, -0.07, -0.032)
  shape.bezierCurveTo(-0.091, -0.069, -0.13, -0.053, -0.122, -0.015)
  part(arc, new ShapeGeometry(shape), mouthInk, 0, 0, 0.014)
  return { base, iris, arc }
}

function face(parent: Object3D) {
  const eyes = [eye(parent, -1), eye(parent, 1)]
  const mouth = group(parent, 0, -0.074, 1.08)
  mouth.rotation.x = 0.1
  const smile = new Shape()
  smile.moveTo(-0.185, 0)
  smile.bezierCurveTo(-0.18, 0.047, -0.098, 0.009, 0, 0.009)
  smile.bezierCurveTo(0.098, 0.009, 0.18, 0.047, 0.185, 0)
  smile.bezierCurveTo(0.169, -0.229, -0.169, -0.229, -0.185, 0)
  part(mouth, new ShapeGeometry(smile, 28), mouthInk)
  const tongue = new Shape()
  tongue.moveTo(-0.112, -0.127)
  tongue.bezierCurveTo(-0.08, -0.075, 0.068, -0.07, 0.103, -0.136)
  tongue.quadraticCurveTo(0, -0.213, -0.112, -0.127)
  part(
    mouth,
    new ShapeGeometry(tongue, 24),
    new MeshBasicMaterial({ color: 0xff7675, side: DoubleSide }),
    0,
    0,
    0.006,
  )
  return { eyes, mouth }
}

const red = vinyl(0x7d050c, 0xf12a13, 0xff6a43, 0.24)
const legRed = vinyl(0x730008, 0xc2180a, 0xff4225, 0.05)
function arm(parent: Object3D, side: number) {
  const shoulder = group(parent, side * 1.022, -0.147, 0.01)
  const mitten = new CapsuleGeometry(0.183, 0.42, 6, 20, 12)
  const p = mitten.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i)
    const w = 0.85 + 0.22 * Math.tanh(8 * u)
    const thumb = Math.exp(
      -((u - 0.103) ** 2 * 90 + (p.getX(i) - 0.174) ** 2 * 52 + (p.getZ(i) - 0.036) ** 2 * 38),
    )
    p.setXYZ(
      i,
      side * (u + 0.37 - 0.025 * thumb),
      w * p.getX(i) + 0.094 * thumb + 0.043 * u,
      w * p.getZ(i) + 0.026 * thumb,
    )
  }
  if (side > 0) mitten.scale(1, 1, -1)
  mitten.computeVertexNormals()
  part(shoulder, mitten, red)
  return shoulder
}
function foot(parent: Object3D, side: number) {
  const leg = group(parent, side * 0.515, -0.707, 0)
  oval(leg, legRed, 0, -0.272, 0.014, 0.194, 0.336, 0.195)
  const pad = oval(leg, red, side * 0.06, -0.477, 0.1, 0.296, 0.212, 0.351)
  pad.rotation.y = side * 0.18
  return leg
}

const feather = new PlaneGeometry(1, 1)
function shadow(parent: Object3D, x: number) {
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord = uv*2.-1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform float opacity;
      void main(){
        float a = 1.-smoothstep(.0,1.,length(coord));
        gl_FragColor = vec4(.30,.067,.012,opacity*a*a);
      }`,
    uniforms: { opacity: { value: 0.4 } },
  })
  const contact = part(parent, feather, mat, x, -1.53, -1.16)
  contact.scale.set(1.33, 0.218, 1)
  return mat
}

export function makeTomato() {
  const root = new Group()
  const shadows = [shadow(root, -0.57), shadow(root, 0.57)]
  const puppet = group(root)
  const head = group(puppet)
  part(head, tomato(), vinyl(0x990509, 0xff341f, 0xff6644, 0.255, true))
  const crown = foliage(head)
  const { eyes, mouth } = face(head)
  const left = arm(head, -1),
    right = arm(head, 1)
  const feet = [foot(puppet, -1), foot(puppet, 1)]
  return { root, puppet, head, crown, eyes, mouth, left, right, feet, shadows }
}
