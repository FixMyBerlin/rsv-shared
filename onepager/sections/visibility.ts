import { getOnepagerCollection, getOnepagerEntry } from '@shared/onepager/content'
import { getRouteLines } from '@shared/onepager/sections/maps/routeLines'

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

export const anchor = (id: SectionId) => SECTIONS.find((section) => section.id === id)?.anchor

export const hasText = (value?: string | null): value is string => Boolean(value?.trim())

// Anchor links to the home page sections, used on subpages
export const menuItems = (visible: Set<SectionId>) =>
  SECTIONS.flatMap((section) =>
    section.menuLabel && section.anchor && visible.has(section.id)
      ? [{ label: section.menuLabel, href: `/#${section.anchor}` }]
      : [],
  )

export const getVisibleSections = async () => {
  const homepage = await getOnepagerEntry('homepage', 'index')
  const afterQuotes = await getOnepagerEntry('homepage', 'bodyafterquotes')
  const routeText = await getOnepagerEntry('homepage', 'bodyroute')
  const participationText = await getOnepagerEntry('homepage', 'bodyparticipation')
  const data = homepage?.data
  if (!data) return new Set<SectionId>()
  const [quotes, segments, geometries, facts, milestones, faqs, sponsors, partners] =
    await Promise.all([
      getOnepagerCollection('onepagerQuotes'),
      getOnepagerCollection('routesegments'),
      getRouteLines(),
      getOnepagerCollection('homepageFacts'),
      getOnepagerCollection('homepageMilestones'),
      getOnepagerCollection('faqs'),
      getOnepagerCollection('logosSponsors'),
      getOnepagerCollection('logosPartners'),
    ])

  const { route, participation } = data
  const visible: Record<SectionId, boolean> = {
    overview:
      data.overview.active && (hasText(homepage?.body) || Boolean(data.overview.images?.length)),
    quotes: data.quotes.active && quotes.length > 0,
    bodyAfterQuotes: hasText(afterQuotes?.body),
    route:
      route.active &&
      (hasText(route.title) ||
        hasText(route.intro) ||
        hasText(routeText?.body) ||
        Boolean(route.images?.length) ||
        (route.showCards && segments.length > 0)),
    map: data.map.active && geometries.length > 0,
    facts: data.facts.active && facts.length > 0,
    timeline: data.timeline.active && milestones.length > 0,
    participation:
      participation.active &&
      (hasText(participation.title) ||
        hasText(participation.intro) ||
        hasText(participationText?.body) ||
        Boolean(participation.download) ||
        Boolean(participation.facts?.length) ||
        Boolean(participation.images?.length)),
    faq: data.faq.active && faqs.length > 0,
    news: data.news.active && data.news.items.length > 0,
    sponsors: data.sponsors.active && sponsors.length > 0,
    partners: data.partners.active && partners.length > 0,
  }

  return new Set(SECTIONS.map((section) => section.id).filter((id) => visible[id]))
}
