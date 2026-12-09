// The privacy policy at stadar.app/privacy (linked from the Play listing and
// from Profile in both apps). Kept as data so it is testable and so the facts
// it shares with the "How my data is used" dialog come from one place.
//
// Update it whenever what Stadar stores or who it talks to changes, and bump
// PRIVACY_LAST_UPDATED.

import { GITHUB_URL } from './profileCopy.js'

export const PRIVACY_TITLE = 'Privacy policy'
export const PRIVACY_LAST_UPDATED = 'December 9, 2026'

// The account-deletion section's id: stadar.app/privacy#delete-account is the
// deletion link Google Play's data-safety form asks for.
export const DELETE_ACCOUNT_ANCHOR = 'delete-account'

export const PRIVACY_INTRO =
  'Stadar helps you find upcoming live sports events near you. It is a personal, non-commercial project. This policy covers the Stadar website (stadar.app) and the Stadar Android app, and explains what they collect, why, and how to delete it.'

export const PRIVACY_SECTIONS = [
  {
    id: 'without-an-account',
    heading: 'Using Stadar without an account',
    paragraphs: [
      'Every part of Stadar works without signing in. Your followed teams, saved events and game notes are then stored only on your device (your browser’s local storage, or the app’s own storage on your phone) and are never sent to Stadar’s servers.',
    ],
  },
  {
    id: 'with-an-account',
    heading: 'If you sign in with Google',
    paragraphs: [
      'Signing in is optional and only used to sync your lists between devices. Google shares your name, email address and a Google account identifier with Stadar. Stadar stores those together with your followed teams, saved events and game notes. Stadar never sees your Google password.',
      'This data is stored in a database hosted on Microsoft Azure in the United States. A sign-in cookie keeps you signed in for up to 30 days of inactivity; Stadar sets no other cookies.',
    ],
  },
  {
    id: 'location',
    heading: 'Your location',
    paragraphs: [
      'Stadar never asks for your device’s location. To pick a starting state, it asks the third-party service ipapi.co to estimate your region from your IP address. You can change the state at any time, and Stadar does not store the result on its servers.',
    ],
  },
  {
    id: 'third-parties',
    heading: 'Services Stadar relies on',
    paragraphs: [
      'Event listings come from the Ticketmaster Discovery API, and SeatGeek is used to find direct ticket links; Stadar’s server makes these requests, not your device. Venue maps are embedded from Google Maps or OpenStreetMap, and the website loads its fonts from Google Fonts, so those services see your IP address when they load. Buying tickets happens on the ticket seller’s own site under its own privacy policy.',
      'Stadar does not sell your data, show ads, or use analytics or tracking tools.',
    ],
  },
  {
    id: 'logs',
    heading: 'Server logs',
    paragraphs: [
      'Like most web services, Stadar’s server keeps short-lived technical logs of requests (the address requested, the response status, and the browser or app version) to keep the service running and fix problems. They are not used to profile anyone.',
    ],
  },
  {
    id: DELETE_ACCOUNT_ANCHOR,
    heading: 'Deleting your account',
    paragraphs: [
      'You can delete your Stadar account and all of its data at any time, in the app or on the web:',
    ],
    steps: [
      'Open Stadar (the Android app, or stadar.app in a browser) and sign in with Google.',
      'Go to Profile and choose “Delete account”.',
      'Confirm. Your name, email, followed teams, saved events and notes are deleted from Stadar’s servers immediately, and you are signed out.',
    ],
    after: [
      'Nothing is kept after deletion apart from the short-lived server logs described above. Data stored only on your device is removed when you clear the browser’s site data or uninstall the app.',
    ],
  },
  {
    id: 'children',
    heading: 'Children',
    paragraphs: [
      'Stadar is not directed at children under 13 and does not knowingly collect their personal information.',
    ],
  },
  {
    id: 'changes',
    heading: 'Changes and contact',
    paragraphs: [
      'If this policy changes, the date at the top changes with it. Questions or requests can be raised on the project’s GitHub page, where the complete source code is also public.',
    ],
    link: { label: 'Stadar on GitHub', href: GITHUB_URL },
  },
]
