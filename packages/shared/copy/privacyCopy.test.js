import test from 'node:test'
import assert from 'node:assert/strict'
import { DELETE_ACCOUNT_ANCHOR, PRIVACY_LAST_UPDATED, PRIVACY_SECTIONS } from './privacyCopy.js'
import { DELETE_ACCOUNT_LABEL, PRIVACY_PATH, PRIVACY_URL } from './profileCopy.js'

const allText = PRIVACY_SECTIONS.flatMap(s => [
  s.heading,
  ...(s.paragraphs ?? []),
  ...(s.steps ?? []),
  ...(s.after ?? []),
]).join(' ')

test('every section has a unique id, a heading and some text', () => {
  const ids = PRIVACY_SECTIONS.map(s => s.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const section of PRIVACY_SECTIONS) {
    assert.match(section.id, /^[a-z-]+$/)
    assert.ok(section.heading.length > 0)
    assert.ok(section.paragraphs.length > 0)
  }
})

test('the deletion section is the anchor the Play data-safety link points at', () => {
  const section = PRIVACY_SECTIONS.find(s => s.id === DELETE_ACCOUNT_ANCHOR)
  assert.ok(section, 'a section carries the delete-account anchor')
  assert.ok(section.steps.length >= 2, 'the deletion steps are spelled out')
  assert.ok(section.steps.some(step => step.includes(DELETE_ACCOUNT_LABEL)), 'the steps name the real button')
})

test('the policy names every third party that receives user data', () => {
  for (const party of ['Google', 'ipapi.co', 'Ticketmaster', 'SeatGeek', 'OpenStreetMap', 'Microsoft Azure']) {
    assert.ok(allText.includes(party), party)
  }
})

test('the web path and the public URL agree', () => {
  assert.ok(PRIVACY_URL.endsWith(PRIVACY_PATH))
  assert.match(PRIVACY_URL, /^https:\/\/stadar\.app\//)
})

test('the policy carries a last-updated date', () => {
  assert.ok(!Number.isNaN(Date.parse(PRIVACY_LAST_UPDATED)))
})
