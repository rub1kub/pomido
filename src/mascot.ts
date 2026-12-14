import { OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { makeTomato } from './model'

export type Reaction =
  | 'add'
  | 'done'
  | 'undo'
  | 'remove'
  | 'celebrate'
  | 'type'
  | 'love'
  | 'twirl'
  | 'wave'
  | 'wink'
  | 'bounce'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const pulse = (x: number) => Math.sin(Math.PI * clamp(x)) ** 2
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

export function mount(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  const scene = new Scene()
  const camera = new OrthographicCamera(-2.2, 2.2, 2.4, -2, 0.1, 30)
  camera.position.set(0, 1.3, 10)
  camera.lookAt(0, 0, 0)
  const { root, puppet, head, eyes, mouth, crown, left, right, feet, shadows } = makeTomato()
  scene.add(root)
  const floor = document.querySelector<HTMLElement>('.floor')!
  const rays = document.querySelector<SVGElement>('.rays')!
  let action: Reaction = 'wave',
    elapsed = 0,
    time = 0,
    spinTime = 2
  let lastAction: Reaction = 'wave',
    lastPhase = 2
  let targetX = 0,
    targetY = 0,
    lookX = 0,
    lookY = 0
  let centerX = 0,
    centerY = 0,
    size = 1
  let visible = true,
    frame = 0,
    then = 0
  let nextBlink = 2.58,
    nextIdle = 8,
    idle = 0
  const rest: Reaction[] = ['wink', 'wave', 'bounce', 'type']
  // Give slow devices room to animate without reducing the resolution of the UI.
  let samples = 0,
    seconds = 0,
    quality = 1
  function resize() {
    const density = Math.min(window.devicePixelRatio || 1, 2)
    const pixels = Math.round(Math.min(1120, size * Math.max(0.84, density * quality)))
    if (pixels > 0 && canvas.width !== pixels) renderer.setSize(pixels, pixels, false)
  }
  function budget(dt: number) {
    if (time < 0.65 || dt === 0 || reduced.matches) return
    samples++
    seconds += dt
    if (samples < 36) return
    if (seconds / samples > 0.02 && quality > 0.42) {
      quality = Math.max(0.42, quality * 0.78)
      resize()
    }
    samples = seconds = 0
  }

  function advance(now: number) {
    frame = 0
    if (!visible || document.hidden) return
    const still = reduced.matches
    const dt = Math.max(0, Math.min((now - then) / 1000, 0.055))
    then = now
    budget(dt)
    elapsed += dt
    time += dt
    spinTime += dt
    if (time >= nextIdle) react(rest[idle++ % rest.length])
    if (time >= nextBlink + 0.2) nextBlink = time + 2.35 + Math.random() * 2.2
    const blink = pulse((time - nextBlink) / 0.192)
    const t = elapsed
    const fade = 1 - clamp(t / 0.26)
    const value = (key: Reaction, seconds: number, delay = 0) => {
      const current = action === key ? pulse((t - delay) / seconds) : 0
      const previous = lastAction === key ? pulse((lastPhase + t - delay) / seconds) * fade * fade : 0
      return Math.max(current, previous)
    }
    const joy = value('celebrate', 1.62)
    const done = value('done', 1.08)
    const giggle = value('love', 1.36)
    const wink = value('wink', 0.87)
    const nod = value('add', 0.66)
    const oops = value('remove', 0.86)
    const hmm = value('undo', 0.84)
    const typing = value('type', 1.3)
    const waving = value('wave', 1.55)
    const turn = clamp((spinTime - 0.05) / 0.93)
    const rotation = Math.PI * 2 * turn * turn * (3 - 2 * turn)
    const spring = value('bounce', 0.77) + value('bounce', 0.52, 0.68) * 0.48
    const jump = Math.max(
      0.3 * done,
      0.36 * spring,
      0.36 * pulse(spinTime / 1.05),
      0.38 * value('celebrate', 0.82),
      0.46 * value('celebrate', 0.86, 0.75),
    )
    const cheer = Math.max(done, joy, giggle)
    const sway = Math.sin(time * 1.78)
    const breath = Math.sin(time * 2.71)
    const follow = 1 - Math.exp(-7.8 * dt)
    lookX += (targetX - lookX) * follow
    lookY += (targetY - lookY) * follow
    const bob = still ? 0 : 0.021 * breath
    const bow = still ? 0 : 0.09 * nod + 0.058 * oops - jump * 0.13
    puppet.position.y = still ? 0 : jump
    puppet.rotation.y = still ? 0 : rotation
    head.scale.set(1 + bow * 0.4 - bob * 0.36, 1 - bow + bob, 1)
    head.position.y = bob - bow
    head.rotation.set(
      still ? 0 : 0.12 * lookY + 0.21 * nod - 0.17 * oops + 0.1 * typing - 0.12 * done,
      still ? 0.1 : 0.12 + 0.265 * lookX + 0.12 * typing + 0.08 * hmm,
      still
        ? -0.04
        : -0.052 +
            0.034 * sway -
            0.17 * wink +
            0.26 * hmm +
            0.12 * oops +
            0.09 * joy * Math.sin(13 * t) +
            0.09 * giggle,
    )
    crown.rotation.z = still
      ? 0
      : Math.sin(time * 2.71 - 0.38) * 0.06 + Math.sin(15 * t) * (cheer + spring) * 0.25 - 0.27 * nod
    crown.rotation.x = still ? 0 : 0.08 * breath + 0.19 * oops
    left.rotation.set(
      0,
      -0.28,
      still ? 0.92 : 0.94 + 0.061 * sway - 1.83 * cheer - 0.45 * spring - 0.66 * wink - 0.3 * nod,
    )
    right.rotation.set(
      0,
      -0.11,
      still
        ? 0.65
        : 0.69 +
            0.069 * breath +
            0.33 * waving * Math.sin(15 * t) +
            0.42 * cheer -
            0.95 * oops -
            1.2 * typing -
            0.88 * hmm -
            0.35 * nod,
    )
    feet.forEach((leg, i) => {
      const side = i * 2 - 1
      leg.rotation.z = still ? 0 : side * (jump * 1.12 + 0.05) + 0.49 * joy * Math.cos(8 * t)
      leg.rotation.x = still ? 0 : side * (jump * 0.52 + joy * 0.54)
      shadows[i].uniforms.opacity.value = still ? 0.42 : 0.42 * clamp(1 - 2.6 * jump)
    })
    for (const [i, eye] of eyes.entries()) {
      const happy = cheer > 0.36 || (i === 1 && wink > 0.24)
      eye.arc.visible = happy && !still
      eye.iris.visible = !eye.arc.visible
      eye.iris.scale.y = still ? 1 : 1 - 0.95 * blink + 0.16 * oops - 0.15 * typing
      eye.base.position.y = 0.082 + (still ? 0 : 0.025 * cheer - 0.043 * lookY)
    }
    mouth.scale.set(
      still ? 1 : 1 + 0.18 * cheer - 0.66 * oops - 0.4 * typing,
      still ? 1 : 1 + 0.35 * cheer - 0.71 * hmm - 0.42 * typing,
      1,
    )
    const handWave = still ? 0 : 0.08 * breath + 0.25 * waving * Math.sin(t * 15)
    rays.style.transform = 'rotate(' + handWave + 'rad) scale(' + (still ? 1 : 1 + 0.14 * cheer) + ')'
    rays.style.opacity = String(still ? 1 : clamp(1 - typing * 2 - oops * 2 - hmm * 2 - 3 * jump))
    floor.style.transform = 'scaleX(' + (still ? 1 : 1 - 0.6 * jump) + ')'
    renderer.render(scene, camera)
    if (!still) schedule()
  }

  function schedule() {
    if (!frame && !document.hidden && visible) frame = requestAnimationFrame(advance)
  }
  function react(key: Reaction) {
    if (reduced.matches) return
    if (key === 'type' && (elapsed < 1.22 || (action === 'celebrate' && elapsed < 1.8))) return
    if (key === 'twirl' && spinTime > 1) spinTime = 0
    lastAction = action
    lastPhase = elapsed
    action = key
    elapsed = 0
    nextIdle = time + 10 + Math.random() * 8
    schedule()
  }
  function measure() {
    const rect = canvas.getBoundingClientRect()
    centerX = rect.left + rect.width / 2
    centerY = rect.top + rect.height / 2
    size = rect.width
  }
  new ResizeObserver(() => {
    measure()
    resize()
    schedule()
  }).observe(canvas)
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) schedule()
  }).observe(canvas)
  addEventListener('scroll', measure, { passive: true })
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || reduced.matches) return
      targetX = Math.tanh(((e.clientX - centerX) / size) * 1.37)
      targetY = Math.tanh(((e.clientY - centerY) / size) * 1.65)
    },
    { passive: true },
  )
  document.addEventListener('pointerleave', () => {
    targetX = targetY = 0
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      then = performance.now()
      schedule()
    }
  })
  canvas.addEventListener('webglcontextrestored', schedule)
  reduced.addEventListener('change', schedule)
  measure()
  advance(performance.now())
  return react
}
