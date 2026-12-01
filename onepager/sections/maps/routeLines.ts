import { RouteGeometryFeatureSchema } from '@shared/cms/routegeometries.schema'
import { z } from 'astro/zod'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// The routegeometries collection keeps one file per line id, so multi-part lines lose parts there
export const getRouteLines = async () => {
  const path = join(process.cwd(), 'src', 'content_cache', 'routeGeometry.json')
  const json = JSON.parse(await readFile(path, 'utf8'))
  return z.object({ features: z.array(RouteGeometryFeatureSchema) }).parse(json).features
}
