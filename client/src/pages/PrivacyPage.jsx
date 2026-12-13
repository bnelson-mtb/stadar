import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeftIcon } from '../components/icons.jsx'
import {
  PRIVACY_INTRO,
  PRIVACY_LAST_UPDATED,
  PRIVACY_SECTIONS,
  PRIVACY_TITLE,
} from '@stadar/shared/copy/privacyCopy.js'

// Public privacy policy: linked from Profile in both apps and from the Google
// Play listing (stadar.app/privacy, and #delete-account for the data-safety
// form's deletion link). Opened directly, Back goes to Discover.
export default function PrivacyPage() {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const previousTitle = document.title
    document.title = `${PRIVACY_TITLE} — Stadar`
    return () => { document.title = previousTitle }
  }, [])

  // The SPA renders after the browser's own jump to #fragment, so do it here.
  useEffect(() => {
    if (!location.hash) return
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView()
  }, [location.hash])

  function handleBack() {
    if (location.key !== 'default') navigate(-1)
    else navigate('/')
  }

  return (
    <div className="min-h-screen bg-night-950 text-ink-100">
      <header className="mx-auto max-w-xl px-[18px] pb-2 pt-4">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Back"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[11px] border border-white/10 bg-white/[.08] text-ink-100 transition-colors duration-150 hover:bg-white/[.14]"
        >
          <ChevronLeftIcon className="h-[17px] w-[17px]" />
        </button>
        <h1 className="mt-5 font-display text-[30px] uppercase leading-none text-white">{PRIVACY_TITLE}</h1>
        <p className="mt-2 text-[11px] uppercase tracking-[.12em] text-ink-500">Last updated {PRIVACY_LAST_UPDATED}</p>
      </header>

      <main className="mx-auto max-w-xl space-y-7 px-[18px] pb-16 pt-4">
        <p className="text-sm leading-relaxed text-ink-200">{PRIVACY_INTRO}</p>

        {PRIVACY_SECTIONS.map(section => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-heading`} className="scroll-mt-6">
            <h2
              id={`${section.id}-heading`}
              className="font-display text-xs uppercase tracking-[.2em] text-radar-400"
            >
              {section.heading}
            </h2>
            {section.paragraphs.map(text => (
              <p key={text} className="mt-2.5 text-sm leading-relaxed text-ink-400">{text}</p>
            ))}
            {section.steps && (
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-200 marker:text-radar-400">
                {section.steps.map(step => <li key={step}>{step}</li>)}
              </ol>
            )}
            {section.after?.map(text => (
              <p key={text} className="mt-2.5 text-sm leading-relaxed text-ink-400">{text}</p>
            ))}
            {section.link && (
              <a
                href={section.link.href}
                target="_blank"
                rel="noreferrer"
                className="mt-2.5 inline-block text-sm font-medium text-radar-400 underline-offset-4 hover:text-radar-300 hover:underline"
              >
                {section.link.label}
              </a>
            )}
          </section>
        ))}
      </main>
    </div>
  )
}
