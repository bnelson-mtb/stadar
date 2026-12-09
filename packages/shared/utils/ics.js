// Builds the text of an .ics calendar file (RFC 5545) for one event.
//
// Every date below is computed from the UTC fields of a timestamp, so the
// output never depends on the timezone of the device that builds it.

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const EVENT_LENGTH = 2 * HOUR // the API has no end time; assume two hours
const MAX_LINE_OCTETS = 75

const pad = (value, width = 2) => String(value).padStart(width, '0')

function formatDate(ms) {
  const d = new Date(ms)
  return `${pad(d.getUTCFullYear(), 4)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`
}

function formatDateTime(ms) {
  const d = new Date(ms)
  return `${formatDate(ms)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`
}

// "YYYY-MM-DD" as the timestamp of that calendar day's midnight, or null.
function parseLocalDate(localDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(localDate ?? '')
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}

// "HH:MM[:SS]" as milliseconds since midnight, or null.
function parseLocalTime(localTime) {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(localTime ?? '')
  return match
    ? Number(match[1]) * HOUR + Number(match[2]) * MINUTE + Number(match[3] ?? 0) * 1000
    : null
}

// An ISO 8601 instant that names its offset ("...Z" or "...-07:00"), or null.
// A string with no offset is rejected rather than handed to Date, which
// would read it in the device's timezone.
function parseInstant(value) {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|([+-])(\d{2}):?(\d{2}))$/.exec(
      value ?? '',
    )
  if (!match) return null
  const [, year, month, day, hour, minute, second, sign, offsetHours, offsetMinutes] = match
  const ms = Date.UTC(
    Number(year), Number(month) - 1, Number(day),
    Number(hour), Number(minute), Number(second ?? 0),
  )
  if (!sign) return ms
  const offset = Number(offsetHours) * HOUR + Number(offsetMinutes) * MINUTE
  return sign === '-' ? ms + offset : ms - offset
}

// The UTC start of a timed event, or null when `dateTime` cannot be trusted
// as that. The API sends the real start instant when Ticketmaster has one,
// and otherwise the end of the venue-local day. The real one differs from the
// venue's wall-clock time by a UTC offset: whole quarter hours, UTC-12 to
// UTC+14. Anything else is not the start.
function reliableStart(dateTime, wallClockMs) {
  const instant = parseInstant(dateTime)
  if (instant === null) return null
  const behindUtc = instant - wallClockMs
  const isOffset =
    behindUtc % (15 * MINUTE) === 0 && behindUtc >= -14 * HOUR && behindUtc <= 12 * HOUR
  return isOffset ? instant : null
}

// RFC 5545 section 3.3.11: backslash, semicolon, comma and line breaks are
// escaped in TEXT values.
function escapeText(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/[;,]/g, '\\$&')
    .replace(/\r\n|\r|\n/g, '\\n')
}

function utf8Length(codePoint) {
  if (codePoint < 0x80) return 1
  if (codePoint < 0x800) return 2
  if (codePoint < 0x10000) return 3
  return 4
}

// RFC 5545 section 3.1: a line is at most 75 octets; a longer one continues
// on the next line after a single space. Splits fall between characters, never
// inside a multi-byte one.
function foldLine(line) {
  let folded = ''
  let octets = 0
  for (const char of line) {
    const size = utf8Length(char.codePointAt(0))
    if (octets + size > MAX_LINE_OCTETS) {
      folded += '\r\n '
      octets = 1
    }
    folded += char
    octets += size
  }
  return folded
}

function startAndEnd(event, dayMs) {
  const timeMs = parseLocalTime(event.localTime)
  if (timeMs === null) {
    // No announced start time: an all-day entry on the venue-local date.
    return [`DTSTART;VALUE=DATE:${formatDate(dayMs)}`, `DTEND;VALUE=DATE:${formatDate(dayMs + 24 * HOUR)}`]
  }

  const wallClockMs = dayMs + timeMs
  const startMs = reliableStart(event.dateTime, wallClockMs)
  if (startMs !== null) {
    return [`DTSTART:${formatDateTime(startMs)}Z`, `DTEND:${formatDateTime(startMs + EVENT_LENGTH)}Z`]
  }

  // The venue's timezone is unknown, so write its wall-clock time as a
  // floating time: right for anyone in the venue's timezone.
  return [`DTSTART:${formatDateTime(wallClockMs)}`, `DTEND:${formatDateTime(wallClockMs + EVENT_LENGTH)}`]
}

// Returns the file's text, or null when the event has no usable date. A timed
// event starts at its UTC instant and is given a two-hour duration; an event
// with no start time becomes an all-day entry on its venue-local date. `now`
// is the creation time stamped on the entry.
export function buildIcsContent(event, { now = new Date() } = {}) {
  const dayMs = parseLocalDate(event.localDate)
  if (dayMs === null) return null

  const location = [event.venue, event.city, event.state].filter(Boolean).join(', ')

  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stadar//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@stadar`,
    `DTSTAMP:${formatDateTime(new Date(now).getTime())}Z`,
    ...startAndEnd(event, dayMs),
    ...(event.name ? [`SUMMARY:${escapeText(event.name)}`] : []),
    ...(location ? [`LOCATION:${escapeText(location)}`] : []),
    // A URI cannot contain whitespace; removing it keeps a stray line break
    // from starting a new property.
    ...(event.ticketUrl ? [`URL:${String(event.ticketUrl).replace(/\s+/g, '')}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ].map(line => `${foldLine(line)}\r\n`).join('')
}
