import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import worker from '../src/index.js'

function bytesToBase64Url(bytes) {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

async function sha256Base64Url(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return bytesToBase64Url(new Uint8Array(digest))
}

function createSqliteWorkerEnv() {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_iterations INTEGER NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      revoked_at INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE TABLE shifts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      start_km REAL NOT NULL,
      end_km REAL,
      distance_km REAL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      status TEXT NOT NULL,
      fuel_cost REAL,
      fuel_consumed REAL
    );
    CREATE TABLE shift_orders (
      id TEXT PRIMARY KEY,
      shift_id TEXT NOT NULL,
      fare INTEGER NOT NULL,
      bonus INTEGER NOT NULL,
      tip INTEGER NOT NULL,
      total_income INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `)

  const env = {
    FRONTEND_ORIGINS: 'http://localhost:5173',
    DB: {
      prepare: (sql) => ({
        bind: (...values) => ({
          all: async () => ({ results: db.prepare(sql).all(...values) }),
          first: async () => db.prepare(sql).get(...values) || null,
          run: async () => {
            const info = db.prepare(sql).run(...values)
            return { meta: { changes: Number(info?.changes || 0) } }
          },
        }),
      }),
    },
  }

  return { db, env }
}

async function seedUserAndSession(db, { userId, username, token }) {
  const nowIso = new Date().toISOString()
  const nowSec = Math.floor(Date.now() / 1000)
  const tokenHash = await sha256Base64Url(token)

  db.prepare(`
    INSERT INTO users (
      id, username, password_salt, password_hash, password_iterations,
      role, status, created_at, updated_at
    ) VALUES (?, ?, 'salt', 'hash', 100000, 'driver', 'active', ?, ?)
  `).run(userId, username, nowIso, nowIso)

  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, expires_at, revoked_at, created_at)
    VALUES (?, ?, ?, ?, NULL, ?)
  `).run(`sess-${userId}`, userId, tokenHash, nowSec + 3600, nowIso)
}

function seedShift(db, {
  id,
  userId,
  status = 'active',
  startedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  endedAt = null,
}) {
  db.prepare(`
    INSERT INTO shifts (
      id, user_id, start_km, end_km, distance_km, started_at, ended_at,
      status, fuel_cost, fuel_consumed
    ) VALUES (?, ?, 100, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userId,
    status === 'completed' ? 120 : null,
    status === 'completed' ? 20 : null,
    startedAt,
    endedAt,
    status,
    status === 'completed' ? 10000 : null,
    status === 'completed' ? 0.5 : null,
  )
}

function seedOrder(db, {
  id,
  shiftId,
  fare = 25000,
  bonus = 0,
  tip = 0,
  createdAt = '2026-12-08T10:00:00.000Z',
}) {
  db.prepare(`
    INSERT INTO shift_orders (id, shift_id, fare, bonus, tip, total_income, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, shiftId, fare, bonus, tip, fare + bonus + tip, createdAt)
}

async function callApi(env, method, path, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const request = new Request(`https://api.example.test${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const response = await worker.fetch(request, env)
  const data = await response.json().catch(() => ({}))
  return { status: response.status, data }
}

const TOKEN_1 = 'token-driver-1-00000000000000000000'
const TOKEN_2 = 'token-driver-2-00000000000000000000'

test('PATCH /api/orders/:id requires bearer authentication', async () => {
  const { db, env } = createSqliteWorkerEnv()
  await seedUserAndSession(db, { userId: 'u1', username: 'driver1', token: TOKEN_1 })
  seedShift(db, { id: 's1', userId: 'u1', status: 'active' })
  seedOrder(db, { id: 'o1', shiftId: 's1', fare: 20000, bonus: 0, tip: 0 })

  const res = await callApi(env, 'PATCH', '/api/orders/o1', {
    body: { fare: 30000, bonus: 5000, tip: 2000 },
  })
  assert.equal(res.status, 401)
})

test('owner updates active-shift order successfully without changing id, shift_id, created_at or row count', async () => {
  const { db, env } = createSqliteWorkerEnv()
  await seedUserAndSession(db, { userId: 'u1', username: 'driver1', token: TOKEN_1 })
  seedShift(db, { id: 's1', userId: 'u1', status: 'active' })
  const originalCreatedAt = '2026-12-08T08:15:30.000Z'
  seedOrder(db, {
    id: 'order-1',
    shiftId: 's1',
    fare: 20000,
    bonus: 1000,
    tip: 0,
    createdAt: originalCreatedAt,
  })

  const res = await callApi(env, 'PATCH', '/api/orders/order-1', {
    token: TOKEN_1,
    body: { fare: 30000, bonus: 5000, tip: 2000 },
  })

  assert.equal(res.status, 200)
  assert.deepEqual(res.data.order, {
    id: 'order-1',
    shift_id: 's1',
    fare: 30000,
    bonus: 5000,
    tip: 2000,
    total_income: 37000,
    created_at: originalCreatedAt,
  })

  const countRow = db.prepare('SELECT COUNT(*) AS total FROM shift_orders').get()
  assert.equal(countRow.total, 1)

  const listRes = await callApi(env, 'GET', '/api/shifts/s1/orders', { token: TOKEN_1 })
  assert.equal(listRes.status, 200)
  assert.equal(listRes.data.orders.length, 1)
  assert.deepEqual(listRes.data.orders[0], res.data.order)
})

test('owner can update order in completed shift and dashboard summary reflects updated totals', async () => {
  const { db, env } = createSqliteWorkerEnv()
  await seedUserAndSession(db, { userId: 'u1', username: 'driver1', token: TOKEN_1 })

  const now = new Date()
  const startedAt = new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString()
  const endedAt = new Date(now.getTime() - 1 * 60 * 60 * 1000).toISOString()

  seedShift(db, {
    id: 's-done',
    userId: 'u1',
    status: 'completed',
    startedAt,
    endedAt,
  })
  seedOrder(db, { id: 'o-done-1', shiftId: 's-done', fare: 25000, bonus: 0, tip: 0 })
  seedOrder(db, { id: 'o-done-2', shiftId: 's-done', fare: 15000, bonus: 5000, tip: 0 })

  const patchRes = await callApi(env, 'PATCH', '/api/orders/o-done-1', {
    token: TOKEN_1,
    body: { fare: 40000, bonus: 6000, tip: 4000 },
  })
  assert.equal(patchRes.status, 200)
  assert.equal(patchRes.data.order.total_income, 50000)

  const listRes = await callApi(env, 'GET', '/api/shifts/s-done/orders', { token: TOKEN_1 })
  assert.equal(listRes.status, 200)
  assert.equal(listRes.data.orders[0].total_income, 50000)

  const summaryRes = await callApi(env, 'GET', '/api/dashboard/summary?period=7d', {
    token: TOKEN_1,
  })
  assert.equal(summaryRes.status, 200)
  assert.equal(summaryRes.data.period_summary.fare, 55000)
  assert.equal(summaryRes.data.period_summary.bonus, 11000)
  assert.equal(summaryRes.data.period_summary.tip, 4000)
  assert.equal(summaryRes.data.period_summary.total_income, 70000)
  assert.equal(summaryRes.data.period_summary.income_after_fuel, 60000)
})

test('forbids updating another user order and returns 404 for missing order', async () => {
  const { db, env } = createSqliteWorkerEnv()
  await seedUserAndSession(db, { userId: 'u1', username: 'driver1', token: TOKEN_1 })
  await seedUserAndSession(db, { userId: 'u2', username: 'driver2', token: TOKEN_2 })
  seedShift(db, { id: 's1', userId: 'u1', status: 'active' })
  seedOrder(db, { id: 'o1', shiftId: 's1', fare: 25000, bonus: 2000, tip: 1000 })

  const otherUserRes = await callApi(env, 'PATCH', '/api/orders/o1', {
    token: TOKEN_2,
    body: { fare: 99000, bonus: 0, tip: 0 },
  })
  assert.equal(otherUserRes.status, 404)

  const missingRes = await callApi(env, 'PATCH', '/api/orders/does-not-exist', {
    token: TOKEN_1,
    body: { fare: 30000, bonus: 0, tip: 0 },
  })
  assert.equal(missingRes.status, 404)

  const row = db.prepare('SELECT fare, bonus, tip, total_income FROM shift_orders WHERE id = ?').get('o1')
  assert.deepEqual({ ...row }, { fare: 25000, bonus: 2000, tip: 1000, total_income: 28000 })
})

test('rejects negative, decimal, non-numeric, and overflowing amounts without mutating DB', async () => {
  const { db, env } = createSqliteWorkerEnv()
  await seedUserAndSession(db, { userId: 'u1', username: 'driver1', token: TOKEN_1 })
  seedShift(db, { id: 's1', userId: 'u1', status: 'active' })
  seedOrder(db, { id: 'o1', shiftId: 's1', fare: 25000, bonus: 2000, tip: 1000 })

  const invalidPayloads = [
    { fare: -1, bonus: 0, tip: 0 },
    { fare: 25000, bonus: -500, tip: 0 },
    { fare: 25000.5, bonus: 0, tip: 0 },
    { fare: 25000, bonus: 0, tip: 1.25 },
    { fare: 'abc', bonus: 0, tip: 0 },
    { fare: '30000', bonus: 0, tip: 0 },
    { fare: null, bonus: 0, tip: 0 },
    { fare: Number.MAX_SAFE_INTEGER, bonus: 1, tip: 0 },
  ]

  for (const payload of invalidPayloads) {
    const res = await callApi(env, 'PATCH', '/api/orders/o1', {
      token: TOKEN_1,
      body: payload,
    })
    assert.equal(res.status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`)
  }

  const row = db.prepare('SELECT fare, bonus, tip, total_income FROM shift_orders WHERE id = ?').get('o1')
  assert.deepEqual({ ...row }, { fare: 25000, bonus: 2000, tip: 1000, total_income: 28000 })
})
