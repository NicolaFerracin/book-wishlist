import { strict as assert } from 'node:assert'
import { after, before, test } from 'node:test'
import type { Server } from 'node:http'
import express from 'express'
import helmet from 'helmet'
import { sameOriginApi } from './browser-security.js'

let server: Server
let url: string
let mutations = 0
before(async () => {
  const app = express()
  app.use(helmet({ contentSecurityPolicy: false }))
  app.use('/api', sameOriginApi)
  app.get('/api/books', (_req, res) => res.json([]))
  app.post('/api/books', (_req, res) => { mutations++; res.json({ ok: true }) })
  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening))
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing test address')
  url = `http://127.0.0.1:${address.port}`
})
after(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())) })

test('same-origin browser requests can mutate the API', async () => {
  const response = await fetch(url + '/api/books', { method: 'POST', headers: { Origin: url } })
  assert.equal(response.status, 200)
  assert.equal(mutations, 1)
})
test('another website cannot mutate or read the API', async () => {
  for (const method of ['GET', 'POST']) {
    const response = await fetch(url + '/api/books', { method, headers: { Origin: 'https://attacker.example' } })
    assert.equal(response.status, 403)
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), null)
  }
  assert.equal(mutations, 1)
})
test('opaque origins and cross-site browser metadata are rejected', async () => {
  const requests: Record<string, string>[] = [{ Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' }]
  for (const headers of requests) {
    const response = await fetch(url + '/api/books', { method: 'POST', headers })
    assert.equal(response.status, 403)
  }
  assert.equal(mutations, 1)
})
test('maintenance requests without a browser origin remain usable', async () => {
  const response = await fetch(url + '/api/books')
  assert.equal(response.status, 200)
})
test('responses have security headers and omit Express identification', async () => {
  const response = await fetch(url + '/api/books')
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.equal(response.headers.get('X-Frame-Options'), 'SAMEORIGIN')
  assert.equal(response.headers.get('X-Powered-By'), null)
})
