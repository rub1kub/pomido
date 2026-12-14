export type Task = {
  id: string
  title: string
  done: boolean
}

export const TASKS_KEY = 'pomido.tasks.v1'

function newId(): string {
  // randomUUID is unavailable on some local HTTP previews.
  return crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
}

function cleanTitle(title: string): string {
  return title
    .trim()
    .slice(0, 180)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd()
}

export function makeTask(title: string): Task | null {
  const text = cleanTitle(title)
  return text ? { id: newId(), title: text, done: false } : null
}

export function readTasks(seed: Task[]): { tasks: Task[]; warning: boolean } {
  const fallback = () => seed.map((task) => ({ ...task }))
  let raw: string | null
  try {
    raw = localStorage.getItem(TASKS_KEY)
  } catch {
    return { tasks: fallback(), warning: true }
  }
  if (raw === null) return { tasks: fallback(), warning: false }

  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { tasks: [], warning: true }
  }
  if (!Array.isArray(data)) return { tasks: [], warning: true }

  const ids = new Set<string>()
  const tasks: Task[] = []
  let warning = false
  for (const item of data as (Partial<Task> | null)[]) {
    const title = typeof item?.title === 'string' && cleanTitle(item.title)
    if (!item || !title) {
      warning = true
      continue
    }
    const id = typeof item.id === 'string' && item.id.trim() && !ids.has(item.id) ? item.id : newId()
    const done = item.done === true
    if (id !== item.id || title !== item.title || done !== item.done) warning = true
    ids.add(id)
    tasks.push({ id, title, done })
  }
  return { tasks, warning }
}

export function writeTasks(tasks: Task[]): boolean {
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks))
    return true
  } catch {
    return false
  }
}
