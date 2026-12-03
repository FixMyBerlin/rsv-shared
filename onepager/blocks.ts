export type SectionId =
  | 'overview'
  | 'quotes'
  | 'bodyAfterQuotes'
  | 'route'
  | 'map'
  | 'facts'
  | 'timeline'
  | 'participation'
  | 'faq'
  | 'news'
  | 'sponsors'
  | 'partners'

// Page order of the home page sections
export const SECTIONS: readonly { id: SectionId; anchor?: string; menuLabel?: string }[] = [
  { id: 'overview', anchor: 'projektuebersicht', menuLabel: 'Projektübersicht' },
  { id: 'quotes', anchor: 'stimmen' },
  { id: 'bodyAfterQuotes' },
  { id: 'route', anchor: 'route', menuLabel: 'Route' },
  { id: 'map', anchor: 'karte', menuLabel: 'Karte' },
  { id: 'facts', anchor: 'kennzahlen' },
  { id: 'timeline', anchor: 'zeitplan', menuLabel: 'Zeitplan' },
  { id: 'participation', anchor: 'beteiligung', menuLabel: 'Beteiligung' },
  { id: 'faq', anchor: 'faq' },
  { id: 'news', anchor: 'aktuelles', menuLabel: 'Aktuelles' },
  { id: 'sponsors', anchor: 'foerderer' },
  { id: 'partners', anchor: 'projektpartner', menuLabel: 'Projektpartner' },
]

// Each section's on/off switch and the Keystatic entries (or entry fields) holding its content
export const BLOCKS: Record<SectionId, { switch?: string; entries: string[] }> = {
  overview: {
    switch: 'homepage.overview.active',
    entries: ['homepage.overview', 'homepage.bodyBeforeQuotes'],
  },
  quotes: { switch: 'homepage.quotes.active', entries: ['homepage.quotes', 'homepageQuotes'] },
  bodyAfterQuotes: { entries: ['homepage.bodyAfterQuotes'] },
  route: {
    switch: 'homepage.route.active',
    entries: ['homepage.route', 'homepage.bodyRoute', 'routesegments'],
  },
  map: { switch: 'homepage.map.active', entries: ['homepage.map'] },
  facts: { switch: 'homepage.facts.active', entries: ['homepage.facts', 'homepageFacts'] },
  timeline: {
    switch: 'homepage.timeline.active',
    entries: ['homepage.timeline', 'homepage.bodyTimeline', 'homepageMilestones'],
  },
  participation: {
    switch: 'homepage.participation.active',
    entries: ['homepage.participation', 'homepage.bodyParticipation'],
  },
  faq: { switch: 'homepage.faq.active', entries: ['homepage.faq', 'faqs'] },
  news: { switch: 'homepage.news.active', entries: ['homepage.news'] },
  sponsors: {
    switch: 'homepage.sponsors.active',
    entries: ['homepage.sponsors', 'logosSponsors'],
  },
  partners: {
    switch: 'homepage.partners.active',
    entries: ['homepage.partners', 'logosPartners'],
  },
}
