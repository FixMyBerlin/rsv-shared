import { keystaticFaqspageConfig } from '@shared/cms/faqspage.keystatic'
import { keystaticHomepageFactsConfig } from '@shared/cms/homepageFacts.keystatic'
import { keystaticHomepageMilestonesConfig } from '@shared/cms/homepageMilestones.keystatic'
import { keystaticLogoWebsiteConfig } from '@shared/cms/logoWebsite.keystatic'
import { keystaticMapImagesConfig } from '@shared/cms/mapImages.keystatic'
import { keystaticRoutegeometries } from '@shared/cms/routegeometries.keystatic'
import { keystaticRoutepageConfig } from '@shared/cms/routepage.keystatic'
import { keystaticRoutesegmentdetailsConfig } from '@shared/cms/routesegmentdetails.keystatic'
import { keystaticSimplifiedlanguagepageConfig } from '@shared/cms/simplifiedlanguagepage.keystatic'
import { keystaticSurveyresultsConfig } from '@shared/cms/surveyresults.keystatic'
import { keystaticSurveyresultspageConfig } from '@shared/cms/surveyresultspage.keystatic'
import {
  keystaticFooterConfig,
  keystaticOnepagerFaqsConfig,
  keystaticOnepagerHeroConfig,
  keystaticOnepagerHomepageConfig,
  keystaticOnepagerImprintpageConfig,
  keystaticOnepagerPartnersConfig,
  keystaticOnepagerPrivacypolicypageConfig,
  keystaticOnepagerQuotesConfig,
  keystaticOnepagerRoutesegmentsConfig,
  keystaticOnepagerSponsorsConfig,
} from './keystatic'

const singletons = {
  homepageHero: keystaticOnepagerHeroConfig,
  homepage: keystaticOnepagerHomepageConfig,
  footer: keystaticFooterConfig,
  routespage: keystaticRoutepageConfig,
  surveyresultspage: keystaticSurveyresultspageConfig,
  surveyresults: keystaticSurveyresultsConfig,
  faqspage: keystaticFaqspageConfig,
  simplifiedlanguagepage: keystaticSimplifiedlanguagepageConfig,
  imprintpage: keystaticOnepagerImprintpageConfig,
  privacypolicypage: keystaticOnepagerPrivacypolicypageConfig,
  logoWebsite: keystaticLogoWebsiteConfig,
}

const collections = {
  homepageQuotes: keystaticOnepagerQuotesConfig,
  homepageFacts: { ...keystaticHomepageFactsConfig, label: 'Kennzahlen' },
  homepageMilestones: { ...keystaticHomepageMilestonesConfig, label: 'Zeitplan' },
  logosSponsors: keystaticOnepagerSponsorsConfig,
  logosPartners: keystaticOnepagerPartnersConfig,
  mapImages: keystaticMapImagesConfig,
  routesegments: keystaticOnepagerRoutesegmentsConfig,
  routesegmentdetails: keystaticRoutesegmentdetailsConfig,
  routegeometries: {
    ...keystaticRoutegeometries,
    label: 'Kartenlinien (aus Trassenscout) [READONLY]',
  },
  faqs: keystaticOnepagerFaqsConfig,
}

type EntryKey = keyof typeof singletons | keyof typeof collections

// Everything a one-pager site passes to Keystatic's `config()`, next to its own storage and brand
export const onepagerKeystatic = {
  singletons,
  collections,
  navigation: {
    Startseite: [
      'homepageHero',
      'logoWebsite',
      'homepage',
      'homepageQuotes',
      'routesegments',
      'homepageFacts',
      'homepageMilestones',
      'faqs',
      'logosSponsors',
      'logosPartners',
    ],
    'Footer & Rechtliches': ['footer', 'imprintpage', 'privacypolicypage'],
  } satisfies Record<string, EntryKey[]>,
}
