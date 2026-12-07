import { astroRouteGeometriesDefinition } from '@shared/cms/routegeometries.astro'
import { onepagerContentCollections } from './contentCollections'

// Everything a one-pager site registers: `export const collections = onepagerCollections`
export const onepagerCollections = {
  ...onepagerContentCollections,
  routegeometries: astroRouteGeometriesDefinition,
}
