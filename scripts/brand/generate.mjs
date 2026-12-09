// Generates every Stadar brand asset (app icons, splash, favicons, Play Store
// graphics) from the stadium-radar mark, rendered by headless Chrome so no
// image library is needed.
//
//   node scripts/brand/generate.mjs
//
// The mark comes from the "Stadar Logo" design project: a stadium-shaped oval
// with inner ovals, a radar sweep and a signal blip, drawn on a 200×200 grid
// (oval spans x 20–180, y 45–155). Below 64px the inner rings drop away and
// strokes thicken, per the design's small-size guidance.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'

export const ACCENT = '#2ed3f2' // radar-400, the app's accent
const NIGHT = '#07090e' // night-950, the app background
const TILE = '#0e1626' // icon tile from the design

let uid = 0

// Full mark (large sizes): outer oval, two inner ovals, sweep, arm, blip + halo.
export function fullMark(color = ACCENT, { halo = true } = {}) {
  const id = `m${uid++}`
  return `
    <defs>
      <clipPath id="${id}c"><rect x="20" y="45" width="160" height="110" rx="55"/></clipPath>
      <linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="100" y1="100" x2="150" y2="22">
        <stop offset="0" stop-color="${color}" stop-opacity="0.6"/>
        <stop offset="1" stop-color="${color}" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect x="20" y="45" width="160" height="110" rx="55" fill="none" stroke="${color}" stroke-width="6"/>
    <rect x="44" y="63" width="112" height="74" rx="37" fill="none" stroke="${color}" stroke-width="3" stroke-opacity="0.55"/>
    <rect x="70" y="80" width="60" height="40" rx="20" fill="none" stroke="${color}" stroke-width="2" stroke-opacity="0.3"/>
    <path d="M100 100 L172 56 L200 14 L108 6 Z" fill="url(#${id}g)" clip-path="url(#${id}c)"/>
    <line x1="100" y1="100" x2="172" y2="56" stroke="${color}" stroke-width="4" stroke-linecap="round" clip-path="url(#${id}c)"/>
    <circle cx="100" cy="100" r="4" fill="${color}"/>
    ${halo ? `<circle cx="150" cy="70" r="15" fill="none" stroke="${color}" stroke-width="2" stroke-opacity="0.45"/>` : ''}
    <circle cx="150" cy="70" r="7" fill="${color}"/>`
}

// App-icon mark: heavier strokes, one inner oval (the design's icon artboard).
export function iconMark(color = ACCENT) {
  const id = `m${uid++}`
  return `
    <defs>
      <clipPath id="${id}c"><rect x="20" y="45" width="160" height="110" rx="55"/></clipPath>
      <linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="100" y1="100" x2="150" y2="22">
        <stop offset="0" stop-color="${color}" stop-opacity="0.6"/>
        <stop offset="1" stop-color="${color}" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect x="20" y="45" width="160" height="110" rx="55" fill="none" stroke="${color}" stroke-width="8"/>
    <rect x="48" y="66" width="104" height="68" rx="34" fill="none" stroke="${color}" stroke-width="4" stroke-opacity="0.5"/>
    <path d="M100 100 L172 56 L200 14 L108 6 Z" fill="url(#${id}g)" clip-path="url(#${id}c)"/>
    <line x1="100" y1="100" x2="172" y2="56" stroke="${color}" stroke-width="6" stroke-linecap="round" clip-path="url(#${id}c)"/>
    <circle cx="150" cy="70" r="10" fill="${color}"/>`
}

// ~64px: oval, arm and blip.
export function mediumMark(color = ACCENT) {
  return `
    <rect x="20" y="45" width="160" height="110" rx="55" fill="none" stroke="${color}" stroke-width="12"/>
    <line x1="100" y1="100" x2="168" y2="58" stroke="${color}" stroke-width="10" stroke-linecap="round"/>
    <circle cx="148" cy="70" r="14" fill="${color}"/>`
}

// 16–32px: just the stadium and the blip.
export function smallMark(color = ACCENT) {
  return `
    <rect x="20" y="45" width="160" height="110" rx="55" fill="none" stroke="${color}" stroke-width="18"/>
    <circle cx="140" cy="76" r="22" fill="${color}"/>`
}

const svg = (body, size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${size}" height="${size}">${body}</svg>`

const centered = (inner, { background = 'transparent' } = {}) => `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Sora:wght@400;600&display=swap" rel="stylesheet">
<style>html,body{margin:0;height:100%;background:${background};overflow:hidden}
body{display:flex;align-items:center;justify-content:center}</style></head><body>${inner}</body></html>`

const radialBackground = `radial-gradient(circle at 50% 42%, #0f2a40 0%, #0a1726 45%, ${NIGHT} 100%)`

function render(outFile, width, height, html) {
  const work = mkdtempSync(join(tmpdir(), 'stadar-brand-'))
  try {
    const page = join(work, 'page.html')
    writeFileSync(page, html)
    const out = resolve(ROOT, outFile)
    mkdirSync(dirname(out), { recursive: true })
    execFileSync(CHROME, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      '--virtual-time-budget=4000',
      `--window-size=${width},${height}`,
      `--screenshot=${out}`,
      pathToFileURL(page).href,
    ], { stdio: 'ignore' })
    if (!existsSync(out)) throw new Error(`Chrome did not write ${outFile}`)
    console.log(`wrote ${outFile} (${width}×${height})`)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

// Square icon on the radial night background (launcher icon, Play icon).
const iconPage = size => centered(svg(iconMark(), Math.round(size * 0.78)), { background: radialBackground })

// Small rounded tile for favicons: cyan on dark reads in light and dark tabs.
const tileSvg = (size, mark) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${size}" height="${size}">
  <rect width="200" height="200" rx="44" fill="${TILE}"/>${mark}</svg>`

const featureGraphic = centered(`
  <div style="display:flex;align-items:center;gap:56px;font-family:'Sora',sans-serif">
    ${svg(fullMark(), 300)}
    <div>
      <div style="font-family:'Anton',sans-serif;font-size:132px;line-height:.95;letter-spacing:.05em;color:#f2f7ff;display:flex;align-items:flex-start">
        <span>STADAR</span><span style="width:16px;height:16px;border-radius:50%;background:${ACCENT};margin:12px 0 0 10px"></span>
      </div>
      <div style="margin-top:18px;font-size:30px;font-weight:600;color:${ACCENT}">Live sports on your radar</div>
    </div>
  </div>`, { background: radialBackground })

export const ASSETS = [
  // Mobile app (Expo). android-icon-background.png is a plain gradient and stays.
  ['mobile/assets/icon.png', 1024, 1024, () => iconPage(1024)],
  // Adaptive-icon layers: keep the mark inside the central 66% safe zone.
  ['mobile/assets/android-icon-foreground.png', 512, 512, () => centered(svg(iconMark(), 380))],
  ['mobile/assets/android-icon-monochrome.png', 432, 432, () => centered(svg(iconMark('#ffffff'), 320))],
  ['mobile/assets/splash-icon.png', 1024, 1024, () => centered(svg(fullMark(), 1000))],
  ['mobile/assets/favicon.png', 48, 48, () => centered(tileSvg(48, smallMark()))],
  // Web app.
  ['client/public/apple-touch-icon.png', 180, 180, () => iconPage(180)],
  // Play Store listing.
  ['mobile/store/icon-512.png', 512, 512, () => iconPage(512)],
  ['mobile/store/feature-graphic-1024x500.png', 1024, 500, () => featureGraphic],
]

// The web favicon stays vector: crisp at every tab size.
export function writeFaviconSvg() {
  const out = resolve(ROOT, 'client/public/favicon.svg')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `${tileSvg(32, smallMark()).replace(' width="32" height="32"', '')}\n`)
  console.log('wrote client/public/favicon.svg')
}

// Google Play wants the 512px icon as a 32-bit PNG. Chrome saves an opaque
// page as 24-bit RGB, so re-encode it with an alpha channel (jimp comes with
// the mobile app's dependencies; run `npm install` in mobile/ first).
async function withAlpha(file) {
  const { createRequire } = await import('node:module')
  const require = createRequire(resolve(ROOT, 'mobile/package.json'))
  const Jimp = require('jimp-compact')
  const out = resolve(ROOT, file)
  const image = await Jimp.read(out)
  image.rgba(true)
  await image.writeAsync(out)
  console.log(`re-encoded ${file} as 32-bit RGBA`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFaviconSvg()
  for (const [file, w, h, page] of ASSETS) render(file, w, h, page())
  await withAlpha('mobile/store/icon-512.png')
}
