import { block } from '@keystatic/core/content-components'

export const keystaticMatomoOptOutConfig = block({
  label: 'Matomo Opt-out (Datenschutz)',
  schema: {},
  ContentView: () => <p>Matomo Opt-out: Haken zum Widerspruch gegen die Webanalyse</p>,
})
