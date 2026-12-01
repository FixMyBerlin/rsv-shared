import { getOnepagerCollection } from '@shared/onepager/content'
import { getRouteLines } from '@shared/onepager/sections/maps/routeLines'
import { hasText } from '@shared/onepager/sections/visibility'
import { routeSegmentStatus } from '@shared/sections/maps/statusDefinition'
import { length, lineString } from '@turf/turf'

const formatLength = (km: number) =>
  km < 1
    ? `${Math.round(km * 1000).toLocaleString('de-DE')} m`
    : `${km.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`

const formatShare = (percent: number) =>
  `${percent.toLocaleString('de-DE', { maximumFractionDigits: percent < 1 ? 2 : 1 })} % Gesamt`

const rows = (pairs: [string | undefined, string | undefined][]) =>
  pairs.flatMap(([label, value]) => (hasText(label) && hasText(value) ? [{ label, value }] : []))

export const getSegments = async () => {
  const [entries, routeLines] = await Promise.all([
    getOnepagerCollection('routesegments'),
    getRouteLines(),
  ])
  const lines = new Map<string, { km: number; status?: string | null }>()
  for (const { id, geometry, properties } of routeLines) {
    const km = (lines.get(id)?.km ?? 0) + length(lineString(geometry.coordinates))
    lines.set(id, { km, status: properties.status })
  }
  const totalKm = [...lines.values()].reduce((sum, line) => sum + line.km, 0)
  // A line belongs to at most one segment: the first one by position wins
  const lineSegments: Record<string, string> = {}

  const segments = [...entries]
    .sort((a, b) => a.data.position - b.data.position)
    .map((entry) => {
      const lineIds = [entry.data.tsSlug].filter((id): id is string => {
        if (!id || !lines.has(id)) return false
        const owner = lineSegments[id]
        if (owner) {
          console.warn(
            `[onepager] Linie "${id}" gehört schon zu "${owner}", ignoriert bei "${entry.slug}".`,
          )
          return false
        }
        lineSegments[id] = entry.slug
        return true
      })
      const km = lineIds.reduce((sum, id) => sum + (lines.get(id)?.km ?? 0), 0)
      const statuses = new Set(lineIds.map((id) => lines.get(id)?.status))
      const statusLabels = [...routeSegmentStatus].flatMap(([status, { label }]) =>
        statuses.has(status) ? [label] : [],
      )
      const lengthText = hasText(entry.data.length)
        ? entry.data.length
        : km > 0
          ? formatLength(km)
          : undefined
      const shareText = km > 0 && totalKm > 0 ? formatShare((km / totalKm) * 100) : undefined
      const { operator, participants, customLabel, customValue } = entry.data

      return {
        entry,
        lineIds,
        hasPanel:
          lineIds.length > 0 ||
          hasText(entry.body) ||
          hasText(entry.data.contact) ||
          Boolean(entry.data.documents?.length) ||
          Boolean(entry.data.socials?.length),
        cardRows: rows([
          ['Länge', lengthText],
          ['Baulastträger', operator],
          ['Beteiligt', participants],
          [customLabel, customValue],
        ]),
        panelRows: rows([
          ['Baulastträger/in', operator],
          ['Planungsstand', statusLabels.join(', ')],
          ['Länge', shareText && lengthText ? `${lengthText} (${shareText})` : lengthText],
          ['Beteiligt', participants],
          [customLabel, customValue],
        ]),
      }
    })

  return { segments, lineSegments }
}
