export interface PolicySection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

/** Privacy policy text. `{operator}` and `{email}` are filled in from the build configuration. */
export const PRIVACY_POLICY: PolicySection[] = [
  {
    heading: 'Who is responsible',
    paragraphs: ['OmniShelf is operated by {operator} (the "controller"). Questions and requests about your data: {email}.'],
  },
  {
    heading: 'What we process',
    bullets: [
      'Account: your email address, your password (stored only as a salted hash by our authentication provider), your name and, if you add them, a username and a short bio. If you sign in with Google or Apple, we receive their identifier and the name and email they share.',
      'Library: the titles you save and everything you add to them: category, status, progress, rating, notes, tags, lists, and whether you own a physical copy, with timestamps.',
      'Technical data: your IP address and request details are processed by our hosting and backend providers to deliver the service and keep it secure.',
      'Optional usage statistics: only if you switch them on in Profile → Privacy & data. A random install ID, event names such as "item added" and the platform. Never titles, notes, your email or your account ID.',
      'Searches: the words you search for are sent to catalogue providers (see below) to find matches and covers.',
    ],
  },
  {
    heading: 'Why we process it, and on what basis',
    bullets: [
      'To provide the app, keep your library and sync it across your devices: performance of our agreement with you (Art. 6(1)(b) GDPR).',
      'To secure the service, prevent abuse and fix errors: our legitimate interests (Art. 6(1)(f) GDPR).',
      'Usage statistics: your consent (Art. 6(1)(a) GDPR), which you can withdraw at any time in the app.',
    ],
    paragraphs: ['We do not sell your data and we do not use it for advertising or profiling.'],
  },
  {
    heading: 'Who receives data',
    bullets: [
      'Supabase: database, authentication and server functions. Our project runs in the EU (Frankfurt).',
      'Cloudflare: hosting and delivery of the web app.',
      'Catalogue providers, used to find titles and cover art: TMDB, Twitch/IGDB, Steam, Apple (iTunes), Deezer, Open Library, AniList, TVmaze, MusicBrainz with the Cover Art Archive, and Wikimedia (Wikidata, Wikipedia). TMDB, IGDB, Steam, iTunes and Deezer are queried through our server, so they do not see your IP address; the others are contacted directly from your device. Cover images are loaded directly from the providers\' image servers.',
      'Google or Apple, only if you choose to sign in with them.',
    ],
    paragraphs: ['Our server keeps a shared cache of catalogue answers (for example "search text → results"). It is not linked to any user.'],
  },
  {
    heading: 'Transfers outside the EU/EEA',
    paragraphs: ['Some providers are based outside the EU/EEA. Where personal data is transferred there, we rely on the safeguards those providers offer, such as the EU standard contractual clauses.'],
  },
  {
    heading: 'How long we keep it',
    bullets: [
      'Account and library: until you delete your account. In the app: Profile → Privacy & data → Delete my account. This removes your cloud data.',
      'Data on your device: until you clear it (Privacy & data → Clear data on this device), sign out, or uninstall.',
      'Cached catalogue answers: up to 30 days.',
    ],
  },
  {
    heading: 'Your rights',
    paragraphs: [
      'You can ask for access to your data, correction, deletion, restriction of processing and a portable copy, and you can object to processing based on legitimate interests. You can withdraw consent at any time.',
      'Most of this you can do yourself in the app: edit your profile, export everything (Profile → Import & export, as JSON or CSV), delete your account, and switch usage statistics off. For anything else write to {email}.',
      'You also have the right to complain to the data protection authority in your country.',
    ],
  },
  {
    heading: 'Browser storage',
    paragraphs: ['The web app stores your sign-in session and your library in your browser (local or session storage). This is strictly necessary for the service. We use no advertising or tracking cookies.'],
  },
  {
    heading: 'Security',
    paragraphs: ['Data is transmitted over encrypted connections. In the database, every library and profile row is protected by row-level security, so an account can only read its own data.'],
  },
  {
    heading: 'Children',
    paragraphs: ['OmniShelf is not intended for children under 16.'],
  },
  {
    heading: 'Changes',
    paragraphs: ['If we change how we handle data, we will update this page and the date above. For significant changes we will tell you in the app.'],
  },
];
