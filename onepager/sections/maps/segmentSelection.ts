// Selected route segment, shared by the map (React) and the overlay panels (Astro script)
type Selection = { slug: string | null; request: number }
type Listener = () => void

export const SEGMENT_PARAM = 'abschnitt'

const listeners = new Set<Listener>()
const noSelection: Selection = { slug: null, request: 0 }
let selection: Selection =
  typeof window === 'undefined'
    ? noSelection
    : { slug: new URLSearchParams(window.location.search).get(SEGMENT_PARAM), request: 0 }

export const getSelection = () => selection
export const getServerSelection = () => noSelection
export const getSelectedSegment = () => selection.slug

export const subscribeToSelectedSegment = (listener: Listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// Selecting the open segment again bumps `request`, so the map moves back to it
export const selectSegment = (slug: string | null) => {
  if (slug === null && selection.slug === null) return
  if (slug !== selection.slug) {
    const url = new URL(window.location.href)
    if (slug) url.searchParams.set(SEGMENT_PARAM, slug)
    else url.searchParams.delete(SEGMENT_PARAM)
    window.history.replaceState(window.history.state, '', url)
  }
  selection = { slug, request: selection.request + 1 }
  listeners.forEach((listener) => listener())
}
