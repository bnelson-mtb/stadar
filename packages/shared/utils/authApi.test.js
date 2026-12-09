import test from 'node:test'
import assert from 'node:assert/strict'
import { setApiBase } from './api.js'
import { deleteAccount } from './authApi.js'

function fakeFetch(response) {
  const calls = []
  const impl = async (url, options) => {
    calls.push({ url, options })
    if (response instanceof Error) throw response
    return response
  }
  return { impl, calls }
}

test('deleteAccount sends an authenticated DELETE to /api/me', async () => {
  setApiBase('https://api.example')
  const { impl, calls } = fakeFetch({ ok: true, status: 204 })

  assert.equal(await deleteAccount(impl), true)
  assert.deepEqual(calls, [
    { url: 'https://api.example/api/me', options: { method: 'DELETE', credentials: 'include' } },
  ])
  setApiBase('')
})

test('deleteAccount reports failure for an error status', async () => {
  for (const status of [401, 429, 500, 503]) {
    const { impl } = fakeFetch({ ok: false, status })
    assert.equal(await deleteAccount(impl), false, `status ${status}`)
  }
})

test('deleteAccount reports failure when the request never reaches the server', async () => {
  const { impl } = fakeFetch(new TypeError('Failed to fetch'))
  assert.equal(await deleteAccount(impl), false)
})
