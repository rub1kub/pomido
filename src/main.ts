import './style.css'
import { makeTask, readTasks, writeTasks, TASKS_KEY, type Task } from './tasks'
import { react, setMessage, sound, animate, initCompanion } from './companion'

const seed: Task[] = [
  { id: 'parcel', title: 'Забрать заказ', done: false },
  { id: 'plants', title: 'Полить растения', done: false },
  { id: 'walk', title: 'Выйти на прогулку', done: false },
  { id: 'book', title: 'Прочитать 10 страниц', done: true },
  { id: 'call', title: 'Позвонить маме', done: true },
]
const list = document.querySelector('#tasks')!
const template = document.querySelector<HTMLTemplateElement>('#row')!
const form = document.querySelector<HTMLFormElement>('#create')!
const input = document.querySelector<HTMLInputElement>('#title')!
const toast = document.querySelector<HTMLElement>('#toast')!
const undo = document.querySelector<HTMLButtonElement>('#undo')!
const warning = document.querySelector<HTMLElement>('#warning')!
const counter = document.querySelector('#counter')!
const arc = document.querySelector<SVGCircleElement>('#arc')!
const rows = new Map<string, HTMLLIElement>()
const initial = readTasks(seed)
let tasks = initial.tasks
let deleted: { task: Task; index: number } | undefined
let hideTimer = 0

function progress() {
  const count = tasks.filter((task) => task.done).length
  counter.parentElement!.style.visibility = tasks.length ? '' : 'hidden'
  counter.textContent = count + ' из ' + tasks.length
  arc.style.strokeDashoffset = String(100 - (count / (tasks.length || 1)) * 100)
  arc.style.opacity = count ? '1' : '0'
  setMessage(
    tasks.length === 0 ? 'Что в планах?' : count === tasks.length ? 'Всё готово!' : 'Всё получится!',
  )
  return count > 0 && count === tasks.length
}

function warn(text: string) {
  warning.textContent = text
  warning.hidden = !text
}

function commit() {
  warn(writeTasks(tasks) ? '' : 'Не удалось сохранить изменения. Они видны только до перезагрузки.')
  return progress()
}

function toggle(task: Task, box: HTMLButtonElement) {
  task.done = !task.done
  box.setAttribute('aria-checked', String(task.done))
  const allDone = commit()
  animate(
    box.querySelector('.box')!,
    [
      { transform: 'scale(.82)' },
      { transform: 'scale(1.16)', offset: 0.48 },
      { transform: 'scale(1)' },
    ],
    370,
  )
  const cue = allDone ? 'celebrate' : task.done ? 'done' : 'undo'
  react(cue)
  sound(cue)
}

function makeRow(task: Task) {
  const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement
  const box = row.querySelector<HTMLButtonElement>('.task')!
  const remove = row.querySelector<HTMLButtonElement>('.delete')!
  row.querySelector('.label span')!.textContent = task.title
  box.setAttribute('aria-checked', String(task.done))
  box.onclick = () => toggle(task, box)
  remove.setAttribute('aria-label', 'Удалить задачу «' + task.title + '»')
  remove.onclick = (event) => erase(task, row, event.detail === 0)
  rows.set(task.id, row)
  return row
}

// Keep the same DOM nodes, focus and on-screen positions during rapid edits.
function moveRows(change: () => void) {
  const positions = new Map<Element, number>()
  for (const row of rows.values()) positions.set(row, row.getBoundingClientRect().top)
  change()
  for (const row of rows.values()) row.getAnimations().forEach((a) => a.cancel())
  const moves = [...rows.values()].map((row) => {
    const top = positions.get(row)
    return { row, delta: top === undefined ? null : top - row.getBoundingClientRect().top }
  })
  for (const { row, delta } of moves) {
    if (delta === null)
      animate(
        row,
        [
          { opacity: 0, transform: 'translateY(-9px) scale(.98)' },
          { opacity: 1, transform: 'none' },
        ],
        340,
      )
    else if (delta)
      animate(row, [{ transform: 'translateY(' + delta + 'px)' }, { transform: 'none' }], 360)
  }
}

function insert(task: Task, index: number) {
  tasks.splice(index, 0, task)
  moveRows(() => list.insertBefore(makeRow(task), list.children[index] ?? null))
  commit()
}

function hideUndo() {
  deleted = undefined
  clearTimeout(hideTimer)
  toast.hidden = true
}
function dismissLater() {
  clearTimeout(hideTimer)
  if (deleted && !toast.contains(document.activeElement)) hideTimer = window.setTimeout(hideUndo, 5200)
}
toast.onpointerenter = (e) => {
  if (e.pointerType === 'mouse') clearTimeout(hideTimer)
}
toast.addEventListener('focusin', () => clearTimeout(hideTimer))
toast.onpointerleave = dismissLater
toast.addEventListener('focusout', () => queueMicrotask(dismissLater))

function erase(task: Task, row: HTMLLIElement, keyboard: boolean) {
  const index = tasks.indexOf(task)
  if (index < 0) return
  tasks.splice(index, 1)
  deleted = { task, index }
  const rect = row.getBoundingClientRect()
  moveRows(() => {
    rows.delete(task.id)
    row.remove()
  })
  const ghost = row.cloneNode(true) as HTMLElement
  ghost.inert = true
  Object.assign(ghost.style, {
    position: 'fixed',
    width: rect.width + 'px',
    top: rect.top + 'px',
    left: rect.left + 'px',
  })
  document.body.append(ghost)
  const exit = animate(
    ghost,
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translateX(16px) scale(.96)' },
    ],
    180,
  )
  if (exit) exit.onfinish = () => ghost.remove()
  else ghost.remove()
  commit()
  sound('remove')
  react('remove')
  toast.hidden = false
  animate(
    toast,
    [
      { opacity: 0, translate: '0 12px' },
      { opacity: 1, translate: '0 0' },
    ],
    240,
  )
  dismissLater()
  if (keyboard) undo.focus({ preventScroll: true })
}

undo.onclick = (e) => {
  if (!deleted) return
  const { task, index } = deleted
  hideUndo()
  insert(task, index)
  sound('undo')
  react('undo')
  if (e.detail === 0) rows.get(task.id)?.querySelector<HTMLButtonElement>('.task')!.focus()
}
form.onsubmit = (e) => {
  e.preventDefault()
  const task = makeTask(input.value)
  input.value = ''
  input.focus({ preventScroll: true })
  if (!task) {
    animate(
      form,
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-4px)' },
        { transform: 'translateX(4px)' },
        { transform: 'none' },
      ],
      230,
    )
    return
  }
  insert(task, 0)
  sound('add')
  react('add')
}

function render(hasWarning: boolean) {
  hideUndo()
  rows.clear()
  list.replaceChildren(...tasks.map(makeRow))
  progress()
  warn(hasWarning ? 'Не удалось прочитать все задачи из памяти браузера.' : '')
}
window.addEventListener('storage', (e) => {
  if (e.key !== TASKS_KEY && e.key !== null) return
  const next = readTasks(seed)
  tasks = next.tasks
  render(next.warning)
})
render(initial.warning)
initCompanion()
