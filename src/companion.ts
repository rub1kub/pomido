import { playSound, type Cue } from './sound'
import type { Reaction } from './mascot'

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const friend = document.querySelector<HTMLButtonElement>('#friend')!
const words = document.querySelector<HTMLElement>('#words')!
const effects = document.querySelector<HTMLElement>('.effects')!
const speaker = document.querySelector<HTMLButtonElement>('#sound')!
const theme = document.querySelector<HTMLButtonElement>('#theme')!
let talkTimer = 0
let message = ''
let expression: ((key: Reaction) => void) | undefined
let audible = false
let count = 0
const taps: Reaction[] = ['love', 'twirl', 'wink', 'bounce', 'wave']
const cheers = ['Так держать!', 'Здорово!', 'Ещё на шаг!', 'Есть!']
const phrases: Partial<Record<Reaction, string[]>> = {
  add: ['Записал!', 'Есть план!'],
  done: cheers,
  remove: ['Убрали!'],
  undo: ['Вернули!'],
  love: ['Обнимаю!'],
  twirl: ['И-и-раз!'],
  wink: ['Мы команда!'],
  wave: ['Привет!'],
  bounce: ['Оп-ля!'],
}

export function animate(node: Element, frames: Keyframe[], duration: number) {
  if (motion.matches || !node.animate) return
  return node.animate(frames, { duration, easing: 'cubic-bezier(.2,.8,.2,1)' })
}

function say(text: string) {
  if (text === words.textContent) return
  words.textContent = text
  animate(
    words.parentElement!,
    [{ opacity: 0.55, scale: '.84' }, { opacity: 1, scale: '1.045', offset: 0.65 }, { scale: '1' }],
    330,
  )
}
export function setMessage(text: string) {
  message = text
  clearTimeout(talkTimer)
  say(message)
}

function burst(hearts: boolean, large: boolean) {
  if (motion.matches) return
  const colors = ['#ff5142', '#85b73b', '#ffb823', '#7399ed', '#fe8494']
  const total = hearts ? 5 : large ? 30 : 10
  effects.replaceChildren()
  const distance = effects.clientWidth / 100
  for (let i = 0; i < total; i++) {
    const item = document.createElement(hearts ? 'div' : 'i')
    if (hearts)
      item.innerHTML =
        '<svg viewBox="0 0 24 24"><path d="M12 21C9 19 1 13 1 7.5 1 2 8 0 12 5 16 0 23 2 23 7.5 23 13 15 19 12 21Z"/></svg>'
    const piece = hearts ? (item.firstElementChild as SVGElement) : item
    const side = i % 2 ? 1 : -1
    const x = 50 + side * (21 + Math.random() * 9)
    const y = 43 + Math.random() * 12
    const dx = side * (8 + Math.random() * 12)
    const dy = (large ? 38 : 24) + Math.random() * 18
    const spin = (Math.random() - 0.5) * (hearts ? 65 : 720)
    piece.style.background = hearts ? '' : colors[i % colors.length]
    piece.style.left = x + '%'
    piece.style.top = y + '%'
    effects.append(piece)
    const path: Keyframe[] = []
    for (let k = 0; k <= 16; k++) {
      const t = k / 16
      const top = dy * (-t + (hearts ? 0.14 : 0.96) * t * t)
      const scale = Math.min(1, t * 9, (1 - t) * 4) * (hearts ? 0.4 + (0.4 * i) / total : 1)
      path.push({
        transform:
          'translate(' +
          dx * t * distance +
          'px,' +
          top * distance * (hearts ? 1.12 : 2.5) +
          'px) rotate(' +
          spin * t +
          'deg) scale(' +
          scale +
          ')',
        opacity: Math.min(1, (1 - t) * 3),
      })
    }
    const a = piece.animate(path, {
      duration: (hearts ? 1100 : 900) + Math.random() * 380,
      delay: i * 8,
      fill: 'both',
    })
    a.onfinish = () => piece.remove()
  }
}

export function react(key: Reaction) {
  expression?.(key)
  if (key === 'type') return
  if (!expression)
    animate(friend, [{ translate: '0 0' }, { translate: '0 -4%' }, { translate: '0 0' }], 440)
  const options = phrases[key]
  if (options) {
    clearTimeout(talkTimer)
    say(options[Math.floor(Math.random() * options.length)])
    talkTimer = window.setTimeout(() => say(message), 2000)
  }
  if (key === 'celebrate' || key === 'done' || key === 'love')
    burst(key === 'love', key === 'celebrate')
}
export function sound(cue: Cue) {
  if (audible) playSound(cue)
}

function updateButtons() {
  const dark = document.documentElement.dataset.theme === 'dark'
  theme.setAttribute('aria-pressed', String(dark))
  theme.title = dark ? 'Включить светлую тему' : 'Включить тёмную тему'
  speaker.setAttribute('aria-pressed', String(audible))
  speaker.title = audible ? 'Выключить звук' : 'Включить звук'
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#1d1c1b' : '#faf9f5')
}
export function initCompanion() {
  try {
    audible = localStorage.getItem('pomido.sound') === 'on'
  } catch {}
  updateButtons()
  speaker.onclick = () => {
    audible = !audible
    updateButtons()
    sound('on')
    try {
      localStorage.setItem('pomido.sound', audible ? 'on' : 'off')
    } catch {}
  }
  theme.onclick = () => {
    const root = document.documentElement
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
    root.dataset.theme = next
    updateButtons()
    try {
      localStorage.setItem('pomido.theme', next)
    } catch {}
  }
  friend.onclick = () => {
    react(taps[count++ % taps.length])
    sound('tap')
  }
  document.querySelector('input')!.addEventListener('input', () => react('type'))
  const canvas = friend.querySelector('canvas')!
  if (!canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })) {
    canvas.hidden = true
    return
  }
  canvas.addEventListener('webglcontextlost', () => friend.classList.remove('live'))
  canvas.addEventListener('webglcontextrestored', () => friend.classList.add('live'))
  import('./mascot')
    .then(({ mount }) => {
      expression = mount(canvas)
      friend.classList.add('live')
    })
    .catch(() => {
      canvas.hidden = true
    })
}
