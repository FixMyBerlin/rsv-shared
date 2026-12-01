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

const isOn = (section?: { active?: boolean }) => section?.active !== false

export const getVisibleSections = async () => {
  const homepage = await getOnepagerEntry('homepage', 'index')
  const afterQuotes = await getOnepagerEntry('homepage', 'bodyafterquotes')
  const data = homepage?.data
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

  const visible: Record<SectionId, boolean> = {
    overview:
      isOn(data?.overview) && (hasText(homepage?.body) || Boolean(data?.overview?.images?.length)),
    quotes: isOn(data?.quotes) && quotes.length > 0,
    bodyAfterQuotes: hasText(afterQuotes?.body),
    route: isOn(data?.route) && (segments.length > 0 || hasText(data?.route?.title)),
    map: isOn(data?.map) && geometries.length > 0,
    facts: isOn(data?.facts) && facts.length > 0,
    timeline: isOn(data?.timeline) && milestones.length > 0,
    faq: isOn(data?.faq) && faqs.length > 0,
    news: isOn(data?.news) && Boolean(data?.links?.length),
    sponsors: isOn(data?.sponsors) && sponsors.length > 0,
    partners: isOn(data?.partners) && partners.length > 0,
  }

  return new Set(SECTIONS.map((section) => section.id).filter((id) => visible[id]))
}
