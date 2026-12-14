import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { makeTask, readTasks, TASKS_KEY, writeTasks } from '../src/tasks.ts'

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
const seed = [{ id: 'initial', title: 'Пробежка', done: false }]

beforeEach(() => {
  const entries = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value),
    },
  })
})

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original)
  else delete globalThis.localStorage
})

test('rejects whitespace and creates unique, trimmed titles with safe length limits', () => {
  assert.equal(makeTask('  \t\n'), null)
  const task = makeTask('  Купить чай  ')
  assert.deepEqual(task, { title: 'Купить чай', id: task.id, done: false })
  assert.ok(task.id)
  assert.notEqual(makeTask(task.title).id, task.id)
  assert.equal(makeTask('а'.repeat(181)).title.length, 180)
  assert.equal(makeTask('а'.repeat(179) + '🍅').title, 'а'.repeat(179))
})

test('distinguishes first visit from an intentionally cleared list', () => {
  const initial = readTasks(seed)
  assert.deepEqual(initial, { tasks: seed, warning: false })
  assert.notEqual(initial.tasks[0], seed[0])
  assert.equal(writeTasks([]), true)
  assert.deepEqual(readTasks(seed), { tasks: [], warning: false })
})

test('preserves order and completion across edits and reloads', () => {
  const tasks = [makeTask('Позвонить'), { ...makeTask('Написать'), done: true }]
  assert.equal(writeTasks(tasks), true)
  assert.deepEqual(JSON.parse(localStorage.getItem(TASKS_KEY)), tasks)
  assert.deepEqual(readTasks(seed), { tasks, warning: false })
  assert.equal(writeTasks(tasks.slice(1)), true)
  assert.deepEqual(readTasks(seed).tasks, tasks.slice(1))
})

test('recovers valid tasks, repairs duplicate IDs and invalid flags without writing back', () => {
  const raw = JSON.stringify([
    seed[0],
    null,
    { id: 'bad', title: 23 },
    { title: '  ' },
    { ...seed[0], title: 'Кофе', done: 'false' },
    { title: 'Растяжка', done: true },
  ])
  localStorage.setItem(TASKS_KEY, raw)
  const { tasks, warning } = readTasks(seed)
  assert.equal(warning, true)
  assert.deepEqual(tasks[0], seed[0])
  assert.deepEqual(
    tasks.map((t) => t.title),
    ['Пробежка', 'Кофе', 'Растяжка'],
  )
  assert.deepEqual(
    tasks.map((t) => t.done),
    [false, false, true],
  )
  assert.equal(new Set(tasks.map((t) => t.id)).size, 3)
  assert.equal(localStorage.getItem(TASKS_KEY), raw)
})

test('reports malformed JSON and unexpected structures', () => {
  for (const raw of ['[', 'null', '{}', 'false', '']) {
    localStorage.setItem(TASKS_KEY, raw)
    assert.deepEqual(readTasks(seed), { tasks: [], warning: true })
    assert.equal(localStorage.getItem(TASKS_KEY), raw)
  }
})

test('handles blocked storage and exhausted quota', () => {
  localStorage.setItem = () => {
    throw new Error('quota')
  }
  assert.equal(writeTasks(seed), false)
  Object.defineProperty(globalThis, 'localStorage', {
    get() {
      throw new Error('access denied')
    },
  })
  assert.deepEqual(readTasks(seed), { tasks: seed, warning: true })
  assert.equal(writeTasks(seed), false)
})
