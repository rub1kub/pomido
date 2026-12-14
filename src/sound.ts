type Note = [delayMs: number, fromHz: number, toHz: number, durationMs: number, peak: number]

const cues = {
  add: [[0, 330, 659, 180, 0.09]],
  done: [
    [0, 587, 659, 220, 0.09],
    [78, 960, 988, 350, 0.07],
  ],
  undo: [
    [0, 659, 587, 150, 0.07],
    [68, 523, 440, 190, 0.08],
  ],
  remove: [[0, 392, 165, 230, 0.1]],
  celebrate: [
    [0, 470, 523, 240, 0.09],
    [82, 600, 659, 240, 0.08],
    [164, 740, 784, 280, 0.08],
    [265, 988, 1047, 500, 0.07],
  ],
  tap: [
    [0, 240, 494, 120, 0.09],
    [65, 740, 587, 150, 0.06],
  ],
  on: [[0, 440, 880, 230, 0.075]],
} satisfies Record<string, Note[]>

export type Cue = keyof typeof cues

let context: AudioContext | undefined

async function play(cue: Cue) {
  if (!context || context.state === 'closed') context = new AudioContext()
  if (context.state !== 'running') await context.resume()

  const now = context.currentTime
  for (const [delay, from, to, duration, peak] of cues[cue]) {
    const start = now + delay / 1000
    const end = start + duration / 1000
    const tone = context.createOscillator()
    const volume = context.createGain()

    tone.frequency.setValueAtTime(from, start)
    tone.frequency.exponentialRampToValueAtTime(to, start + 0.038)
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(peak, start + 0.006)
    volume.gain.exponentialRampToValueAtTime(0.001, end - 0.02)
    volume.gain.linearRampToValueAtTime(0, end)

    tone.connect(volume).connect(context.destination)
    tone.start(start)
    tone.stop(end)
  }
}

export function playSound(cue: Cue): void {
  if (typeof AudioContext === 'undefined') return
  // Browsers can deny audio playback even when Web Audio is available.
  void play(cue).catch(() => {})
}
