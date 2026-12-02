import * as mapConfig from '@config/map'
import type { RouteGeometryFeature } from '@shared/cms/routegeometries.schema'
import {
  getSelection,
  getServerSelection,
  selectSegment,
  subscribeToSelectedSegment,
} from '@shared/onepager/sections/maps/segmentSelection'
import { getLinePaintRouteMap, routeSegmentStatus } from '@shared/sections/maps/statusDefinition'
import { TipMarker } from '@shared/sections/maps/TipMarker'
import { along, bbox, featureCollection, length, lineString } from '@turf/turf'
import { clsx } from 'clsx'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  AttributionControl,
  Layer,
  Map,
  MapProvider,
  Marker,
  NavigationControl,
  Source,
  useMap,
  type MapLayerMouseEvent,
} from 'react-map-gl/maplibre'

type Props = {
  features: RouteGeometryFeature[]
  lineSegments: Record<string, string>
  segmentTitles: Record<string, string>
}

const { MAP_CONFIG } = mapConfig
// Optional export in config/map.ts; sites without it get this default
const SELECTED_LINE_COLOR =
  'SELECTED_LINE_COLOR' in mapConfig && typeof mapConfig.SELECTED_LINE_COLOR === 'string'
    ? mapConfig.SELECTED_LINE_COLOR
    : '#111827'
const SELECTED_MARKER_SHADOW = 'drop-shadow(0 6px 14px rgb(17 24 39 / 0.5))'
const LOCALE = {
  'Map.Title': 'Karte',
  'NavigationControl.ZoomIn': 'Hineinzoomen',
  'NavigationControl.ZoomOut': 'Herauszoomen',
  'AttributionControl.ToggleAttribution': 'Quellenangaben ein- oder ausblenden',
  'CooperativeGesturesHandler.MobileHelpText': 'Karte mit zwei Fingern bewegen',
}

// Keeps the whole route visible next to (desktop) or below (phone) the open panel
const FitRouteBesidePanel = ({
  features,
  loaded,
  selection,
}: Pick<Props, 'features'> & {
  loaded: boolean
  selection: ReturnType<typeof getSelection>
}) => {
  const { current: map } = useMap()

  useEffect(
    function fitRouteBesidePanel() {
      const selected = selection.slug
      if (!map || !loaded || !selected) return
      const [minLng, minLat, maxLng, maxLat] = bbox(featureCollection(features))
      const desktop = window.matchMedia('(min-width: 1024px)').matches
      const panel = document.querySelector<HTMLElement>(`[data-segment-panel="${selected}"]`)
      // 48px clears the panel's top offset and the marker labels above the line
      const top = Math.min((panel?.offsetHeight ?? 0) + 48, map.getContainer().clientHeight - 176)
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        {
          padding: desktop
            ? { top: 60, bottom: 60, left: 500, right: 60 }
            : { top, bottom: 56, left: 40, right: 40 },
          duration: reduceMotion ? 0 : 600,
          // flyTo (the default) jumps far off at min zoom, which phones sit at
          linear: true,
        },
      )
    },
    [map, loaded, selection, features],
  )

  return null
}

export const RouteStatusMap = ({ features, lineSegments, segmentTitles }: Props) => {
  const selection = useSyncExternalStore(
    subscribeToSelectedSegment,
    getSelection,
    getServerSelection,
  )
  const selected = selection.slug
  const [cursor, setCursor] = useState('grab')
  const [loaded, setLoaded] = useState(false)

  const linked = featureCollection(features.filter((feature) => lineSegments[feature.id]))
  const unlinked = featureCollection(features.filter((feature) => !lineSegments[feature.id]))
  const [minLng, minLat, maxLng, maxLat] = bbox(featureCollection(features))

  const selectedLineIds = Object.keys(lineSegments).filter((id) => lineSegments[id] === selected)
  const markerParts: Record<string, { feature: RouteGeometryFeature; km: number }> = {}
  for (const feature of features) {
    const km = length(lineString(feature.geometry.coordinates))
    if (km > (markerParts[feature.id]?.km ?? -1)) markerParts[feature.id] = { feature, km }
  }

  const handleClick = (event: MapLayerMouseEvent) => {
    // A marker click also reaches the map; the marker button handles it
    const target = event.originalEvent.target
    if (target instanceof Element && target.closest('.maplibregl-marker')) return
    const id = event.features?.[0]?.properties?.subsectionSlug
    if (typeof id === 'string' && lineSegments[id]) selectSegment(lineSegments[id])
  }

  return (
    <MapProvider>
      <Map
        id="routeStatusMap"
        initialViewState={{
          bounds: [
            [minLng, minLat],
            [maxLng, maxLat],
          ],
          fitBoundsOptions: { padding: 60 },
        }}
        minZoom={MAP_CONFIG.MINZOOM}
        maxZoom={MAP_CONFIG.MAXZOOM}
        mapStyle={MAP_CONFIG.MAPTILER_STYLE}
        style={{ width: '100%', height: '100%' }}
        locale={LOCALE}
        interactiveLayerIds={['route-lines-hit']}
        onLoad={(event) => {
          event.target.touchZoomRotate.disableRotation()
          event.target.keyboard.disableRotation()
          setLoaded(true)
        }}
        onClick={handleClick}
        onMouseMove={(event) => setCursor(event.features?.length ? 'pointer' : 'grab')}
        onMouseLeave={() => setCursor('grab')}
        cursor={cursor}
        attributionControl={false}
        cooperativeGestures
        dragRotate={false}
        touchPitch={false}
        scrollZoom={false}
      >
        <Source id="route-lines-unlinked" type="geojson" data={unlinked} />
        <Layer
          id="route-lines-unlinked"
          source="route-lines-unlinked"
          type="line"
          paint={getLinePaintRouteMap()}
        />
        <Source id="route-lines-linked" type="geojson" data={linked} />
        <Layer
          id="route-lines-linked"
          source="route-lines-linked"
          type="line"
          paint={{ ...getLinePaintRouteMap(), 'line-width': 5 }}
        />
        <Layer
          id="route-lines-selected"
          source="route-lines-linked"
          type="line"
          filter={['in', ['get', 'subsectionSlug'], ['literal', selectedLineIds]]}
          paint={{ 'line-width': 6, 'line-color': SELECTED_LINE_COLOR }}
        />
        <Layer
          id="route-lines-hit"
          source="route-lines-linked"
          type="line"
          paint={{ 'line-width': 24, 'line-opacity': 0 }}
        />
        {Object.entries(markerParts).map(([key, { feature, km }]) => {
          const status = feature.properties.status
            ? routeSegmentStatus.get(feature.properties.status)
            : undefined
          if (!status) return null
          const [longitude, latitude] = along(lineString(feature.geometry.coordinates), km / 2)
            .geometry.coordinates
          const segment = lineSegments[feature.id]
          const isSelected = Boolean(selected) && segment === selected
          const icon = (
            <span
              className={clsx(
                'flex size-6 items-center justify-center rounded-full',
                status.colorClass,
              )}
            >
              <img src={status.icon.src} alt="" className="size-5" />
            </span>
          )
          return (
            <Marker
              key={key}
              longitude={longitude}
              latitude={latitude}
              anchor="center"
              ref={(marker) => {
                // MapLibre would label every marker "Map marker" with role=button
                const element = marker?.getElement()
                element?.setAttribute('role', segment ? 'group' : 'img')
                element?.setAttribute(
                  'aria-label',
                  segment ? (segmentTitles[segment] ?? 'Abschnitt') : status.label,
                )
              }}
              style={{
                // Both keys always set: react-map-gl never clears a dropped style key
                filter: isSelected ? SELECTED_MARKER_SHADOW : 'none',
                zIndex: isSelected ? 1 : 0,
              }}
            >
              <TipMarker anchor="top" style={{ cursor: segment ? 'pointer' : 'default' }}>
                {segment ? (
                  <button
                    type="button"
                    data-segment-marker={segment}
                    aria-label={`${segmentTitles[segment] ?? 'Abschnitt'} (${status.label}): Details anzeigen`}
                    className="relative block cursor-pointer touch-manipulation p-1 select-none before:absolute before:-inset-1.5"
                    onClick={() => selectSegment(segment)}
                  >
                    {icon}
                  </button>
                ) : (
                  <span className="block p-1">{icon}</span>
                )}
              </TipMarker>
            </Marker>
          )
        })}
        <FitRouteBesidePanel features={features} loaded={loaded} selection={selection} />
        <NavigationControl position="top-right" showCompass={false} />
        <AttributionControl compact position="bottom-right" />
      </Map>
    </MapProvider>
  )
}
