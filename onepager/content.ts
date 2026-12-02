import type { onepagerCollections } from '@shared/onepager/cms/collections'
import type { z } from 'astro/zod'
import { getCollection, getEntry, render } from 'astro:content'

type Definitions = typeof onepagerCollections

type CollectionName = keyof Definitions
type SchemaOf<S> = S extends (ctx: never) => infer R ? R : S
type DataOf<D> = D extends { schema?: infer S }
  ? SchemaOf<Exclude<S, undefined>> extends infer Z extends z.ZodTypeAny
    ? z.output<Z>
    : never
  : never

export type OnepagerEntry<C extends CollectionName> = {
  id: string
  collection: C
  body?: string
  data: DataOf<Definitions[C]>
} & (C extends 'routesegments' ? { slug: string } : unknown)

// Cast once here, so shared/ still type-checks in sites without these collections
const anyGetCollection = getCollection as unknown as (collection: string) => Promise<unknown[]>
const anyGetEntry = getEntry as unknown as (collection: string, id: string) => Promise<unknown>
const anyRender = render as unknown as (entry: unknown) => ReturnType<typeof render>

export const getOnepagerCollection = async <C extends CollectionName>(collection: C) =>
  (await anyGetCollection(collection)) as OnepagerEntry<C>[]

export const getOnepagerEntry = async <C extends CollectionName>(collection: C, id: string) =>
  (await anyGetEntry(collection, id)) as OnepagerEntry<C> | undefined

export const renderEntry = (entry: OnepagerEntry<CollectionName>) => anyRender(entry)
