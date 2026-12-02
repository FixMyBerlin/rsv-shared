import { astroFaqspageDefinition } from '@shared/cms/faqspage.astro'
import { astroHomepageFactsDefinition } from '@shared/cms/homepageFacts.astro'
import { astroHomepageMilestonesDefinition } from '@shared/cms/homepageMilestones.astro'
import { astroImprintpageDefinition } from '@shared/cms/imprintpage.astro'
import { astroLogoWebsiteDefinition } from '@shared/cms/logoWebsite.astro'
import { astroMapImagesDefinition } from '@shared/cms/mapImages.astro'
import { astroPrivacypolicypageDefinition } from '@shared/cms/privacypolicypage.astro'
import { astroRouteGeometriesDefinition } from '@shared/cms/routegeometries.astro'
import { astroRoutepageDefinition } from '@shared/cms/routepage.astro'
import { astroRoutesegmentdetailsDefinition } from '@shared/cms/routesegmentdetails.astro'
import { astroSimplifiedlanguagepageDefinition } from '@shared/cms/simplifiedlanguagepage.astro'
import { astroSurveyresultsDefinition } from '@shared/cms/surveyresults.astro'
import { astroSurveyresultspageDefinition } from '@shared/cms/surveyresultspage.astro'
import {
  astroFooterDefinition,
  astroOnepagerFaqsDefinition,
  astroOnepagerHeroDefinition,
  astroOnepagerHomepageDefinition,
  astroOnepagerPartnersDefinition,
  astroOnepagerQuotesDefinition,
  astroOnepagerRoutesegmentsDefinition,
  astroOnepagerSponsorsDefinition,
  astroQuotesTypesOnlyDefinition,
} from './astro'

// Everything a one-pager site registers: `export const collections = onepagerCollections`
export const onepagerCollections = {
  // singletons:
  homepageHero: astroOnepagerHeroDefinition,
  homepage: astroOnepagerHomepageDefinition,
  footer: astroFooterDefinition,
  routepage: astroRoutepageDefinition,
  surveyresultspage: astroSurveyresultspageDefinition,
  surveyresults: astroSurveyresultsDefinition,
  faqspage: astroFaqspageDefinition,
  simplifiedlanguagepage: astroSimplifiedlanguagepageDefinition,
  imprintpage: astroImprintpageDefinition,
  privacypolicypage: astroPrivacypolicypageDefinition,
  logoWebsite: astroLogoWebsiteDefinition,
  // collections:
  homepageQuotes: astroQuotesTypesOnlyDefinition,
  onepagerQuotes: astroOnepagerQuotesDefinition,
  homepageFacts: astroHomepageFactsDefinition,
  homepageMilestones: astroHomepageMilestonesDefinition,
  logosSponsors: astroOnepagerSponsorsDefinition,
  logosPartners: astroOnepagerPartnersDefinition,
  mapImages: astroMapImagesDefinition,
  routesegments: astroOnepagerRoutesegmentsDefinition,
  routegeometries: astroRouteGeometriesDefinition,
  routesegmentdetails: astroRoutesegmentdetailsDefinition,
  faqs: astroOnepagerFaqsDefinition,
}
