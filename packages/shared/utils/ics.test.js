import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildIcsContent } from './ics.js'

const base = {
  id: 'evt1',
  name: 'Utah Jazz vs. Denver Nuggets',
  venue: 'Delta Center',
  city: 'Salt Lake City',
  state: 'UT',
  localDate: '2026-11-20',
}

test('timed event: starts at the venue-local time and runs two hours', () => {
  const lines = buildIcsContent({ ...base, localTime: '19:00:00' }).split('\r\n')
  assert.ok(lines.includes('DTSTART:20261120T190000'))
  assert.ok(lines.includes('DTEND:20261120T210000'))
  assert.ok(lines.includes('UID:evt1@stadar'))
  assert.ok(lines.includes('SUMMARY:Utah Jazz vs. Denver Nuggets'))
  assert.ok(lines.includes('LOCATION:Delta Center\\, Salt Lake City\\, UT'))
  assert.equal(lines[0], 'BEGIN:VCALENDAR')
  assert.equal(lines.at(-2), 'END:VCALENDAR')
})

test('every line, including the last, ends with CRLF', () => {
  for (const event of [base, { ...base, localTime: '19:00:00' }]) {
    const ics = buildIcsContent(event)
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
    assert.ok(!ics.endsWith('\r\n\r\n'))
    assert.equal(ics.split('\r\n').at(-1), '')
  }
})

test('timed event crossing midnight ends on the next day', () => {
  const lines = buildIcsContent({ ...base, localDate: '2026-11-30', localTime: '23:00:00' }).split('\r\n')
  assert.ok(lines.includes('DTSTART:20261130T230000'))
  assert.ok(lines.includes('DTEND:20261201T010000'))
})

test('date-only event is an all-day entry ending the next day', () => {
  const lines = buildIcsContent(base).split('\r\n')
  assert.ok(lines.includes('DTSTART;VALUE=DATE:20261120'))
  assert.ok(lines.includes('DTEND;VALUE=DATE:20261121'))
})

test('ticket URL is included only when present', () => {
  const withUrl = buildIcsContent({ ...base, ticketUrl: 'https://tickets.example/evt1' })
  assert.ok(withUrl.includes('URL:https://tickets.example/evt1'))
  assert.ok(!buildIcsContent(base).includes('URL:'))
})

test('timed event crossing midnight on 31 December rolls into the next year', () => {
  const lines = buildIcsContent({ ...base, localDate: '2026-12-31', localTime: '23:00:00' }).split('\r\n')
  assert.ok(lines.includes('DTSTART:20261231T230000'))
  assert.ok(lines.includes('DTEND:20270101T010000'))
})

test('a start time without seconds is padded', () => {
  const lines = buildIcsContent({ ...base, localTime: '19:30' }).split('\r\n')
  assert.ok(lines.includes('DTSTART:20261120T193000'))
  assert.ok(lines.includes('DTEND:20261120T213000'))
})

// --- RFC 5545 fixes -------------------------------------------------------

// 7 PM Mountain Standard Time on 20 Nov 2026 is 02:00 UTC on 21 Nov.
const timed = { ...base, localTime: '19:00:00', dateTime: '2026-11-21T02:00:00Z' }
const NOW = new Date('2026-11-12T15:04:05Z')

const unfold = ics => ics.replace(/\r\n /g, '')
const linesOf = (event, options) => unfold(buildIcsContent(event, options)).split('\r\n')

test('timed event with a UTC instant is written in UTC, not as a floating time', () => {
  const lines = linesOf(timed)
  assert.ok(lines.includes('DTSTART:20261121T020000Z'))
  assert.ok(lines.includes('DTEND:20261121T040000Z'))
})

test('an instant written with a numeric offset gives the same UTC start', () => {
  const lines = linesOf({ ...timed, dateTime: '2026-11-20T19:00:00.000-07:00' })
  assert.ok(lines.includes('DTSTART:20261121T020000Z'))
  assert.ok(lines.includes('DTEND:20261121T040000Z'))
})

test('a dateTime that is not the start instant falls back to the venue-local floating time', () => {
  // What the API sends when Ticketmaster gives a local time but no UTC
  // instant: the end of the venue-local day, not the start.
  const lines = linesOf({ ...timed, dateTime: '2026-11-21T06:59:59.9999999Z' })
  assert.ok(lines.includes('DTSTART:20261120T190000'))
  assert.ok(lines.includes('DTEND:20261120T210000'))
})

test('a dateTime with no UTC designator is never read in the machine timezone', () => {
  const lines = linesOf({ ...timed, dateTime: '2026-11-21T02:00:00' })
  assert.ok(lines.includes('DTSTART:20261120T190000'))
  assert.ok(lines.includes('DTEND:20261120T210000'))
})

test('date-only event stays all-day on the venue-local date despite its end-of-day dateTime', () => {
  const lines = linesOf({ ...base, dateTime: '2026-11-21T11:59:59.9999999Z' })
  assert.ok(lines.includes('DTSTART;VALUE=DATE:20261120'))
  assert.ok(lines.includes('DTEND;VALUE=DATE:20261121'))
})

test('an unreadable start time makes the event all-day', () => {
  const lines = linesOf({ ...base, localTime: 'TBD' })
  assert.ok(lines.includes('DTSTART;VALUE=DATE:20261120'))
  assert.ok(lines.includes('DTEND;VALUE=DATE:20261121'))
})

test('commas, semicolons, backslashes and newlines are escaped in SUMMARY and LOCATION', () => {
  const lines = linesOf({
    ...base,
    name: 'Jazz, Nuggets; "Rivalry" \\ Night\nGame 2',
    venue: 'Arena; North, Gate 3',
  })
  assert.ok(lines.includes('SUMMARY:Jazz\\, Nuggets\\; "Rivalry" \\\\ Night\\nGame 2'))
  assert.ok(lines.includes('LOCATION:Arena\\; North\\, Gate 3\\, Salt Lake City\\, UT'))
})

test('a line break in the ticket URL cannot start a new property', () => {
  const ics = buildIcsContent({ ...base, ticketUrl: 'https://tickets.example/evt1\r\nATTENDEE:mailto:x@example.com' })
  assert.ok(!ics.split('\r\n').some(line => line.startsWith('ATTENDEE')))
})

test('DTSTAMP is the given time in UTC', () => {
  assert.ok(linesOf(timed, { now: NOW }).includes('DTSTAMP:20261112T150405Z'))
  assert.ok(linesOf(base, { now: NOW }).includes('DTSTAMP:20261112T150405Z'))
})

test('DTSTAMP defaults to the current time', () => {
  const stamp = linesOf(timed).find(line => line.startsWith('DTSTAMP:'))
  assert.match(stamp ?? '', /^DTSTAMP:\d{8}T\d{6}Z$/)
})

test('lines longer than 75 octets are folded and unfold to the original', () => {
  const ticketUrl = `https://www.ticketmaster.com/utah-jazz-vs-denver-nuggets-salt-lake-city-utah-11-20-2026/event/1E00612345678901?${'x'.repeat(120)}`
  const ics = buildIcsContent({ ...base, ticketUrl })
  const physical = ics.split('\r\n')
  for (const line of physical) assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `too long: ${line}`)
  const urlStart = physical.findIndex(line => line.startsWith('URL:'))
  assert.ok(physical[urlStart + 1].startsWith(' '))
  assert.ok(unfold(ics).split('\r\n').includes(`URL:${ticketUrl}`))
})

test('folding counts octets and never splits a multi-byte character', () => {
  const name = 'Montréal Canadiens 🏒 vs. Utah Mammoth 🦣 — soirée du hockey à Salt Lake City 🏔️🏔️🏔️'
  const ics = buildIcsContent({ ...base, name })
  for (const line of ics.split('\r\n')) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `too long: ${line}`)
    assert.ok(!line.includes('�'))
    assert.equal(Buffer.from(line, 'utf8').toString('utf8'), line)
  }
  assert.ok(unfold(ics).split('\r\n').includes(`SUMMARY:${name}`))
})

test('an event with no usable date has no calendar entry', () => {
  assert.equal(buildIcsContent({ ...base, localDate: undefined }), null)
  assert.equal(buildIcsContent({ ...base, localDate: '' }), null)
  assert.equal(buildIcsContent({ ...base, localDate: 'TBD', localTime: '19:00:00' }), null)
})

test('missing venue, city or state are left out of LOCATION', () => {
  assert.ok(linesOf({ ...base, venue: undefined }).includes('LOCATION:Salt Lake City\\, UT'))
  assert.ok(linesOf({ ...base, city: null, state: '' }).includes('LOCATION:Delta Center'))
  const bare = buildIcsContent({ id: 'evt1', name: 'Game', localDate: '2026-11-20' })
  assert.ok(!bare.includes('LOCATION'))
  assert.ok(!bare.includes('undefined'))
  assert.ok(!bare.includes('NaN'))
})

test('a missing name leaves SUMMARY out rather than writing "undefined"', () => {
  const ics = buildIcsContent({ ...base, name: undefined })
  assert.ok(!ics.includes('SUMMARY'))
  assert.ok(!ics.includes('undefined'))
})
