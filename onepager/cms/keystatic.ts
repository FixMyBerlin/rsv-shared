import { collection, fields, singleton } from '@keystatic/core'
import { mdxComponentsKeystatic } from '@shared/cms/components/mdxComponentsKeystatic'
import { keystaticFaqsConfig } from '@shared/cms/faqs.keystatic'
import { keystaticHomepageConfig } from '@shared/cms/homepage.keystatic'
import { keystaticHomepageHeroConfig } from '@shared/cms/homepageHero.keystatic'
import { keystaticHomepageQuotesConfig } from '@shared/cms/homepageQuotes.keystatic'
import { keystaticImprintpageConfig } from '@shared/cms/imprintpage.keystatic'
import { keystaticLogosPartnersConfig } from '@shared/cms/logosPartners.keystatic'
import { keystaticLogosSponsorsConfig } from '@shared/cms/logosSponsors.keystatic'
import { keystaticPrivacypolicypageConfig } from '@shared/cms/privacypolicypage.keystatic'
import { keystaticRoutesegmentsConfig } from '@shared/cms/routesegments.keystatic'

// The map blocks link to the old route pages, so the one-pager editors leave them out
const mdxBlocks = (imagePath: string) =>
  Object.fromEntries(
    Object.entries(mdxComponentsKeystatic(imagePath)).filter(
      ([name]) => name !== 'Map' && name !== 'MapImage',
    ),
  )

export const homepageBasePath = 'src/content/homepage'
export const newsVariants = ['links', 'cards'] as const
const newsVariantLabels = { links: 'Linkliste', cards: 'Cards' } satisfies Record<
  (typeof newsVariants)[number],
  string
>
export const introLayouts = ['beside', 'below'] as const
const introLayoutLabels = {
  beside: 'Text rechts neben dem Titel',
  below: 'Text unter dem Titel',
} satisfies Record<(typeof introLayouts)[number], string>
export const heroLayouts = ['background', 'split'] as const
const heroLayoutLabels = {
  background: 'Bild im Hintergrund, Text darauf',
  split: 'Text links, Bild rechts',
} satisfies Record<(typeof heroLayouts)[number], string>

const entriesIn = (name: string) => `Die Einträge stehen in der Seitenleiste unter „${name}“.`

const activeField = () =>
  fields.checkbox({
    label: 'Bereich anzeigen',
    description:
      'Ausgeschaltet wird der Bereich nicht angezeigt. Ohne Inhalt bleibt er auch eingeschaltet ausgeblendet.',
    defaultValue: true,
  })
const titleField = () => fields.text({ label: 'Titel', description: 'Überschrift des Bereichs.' })
const introField = () =>
  fields.text({
    label: 'Einleitung (optional)',
    description: 'Kurzer Text zur Überschrift. Wo er steht, legt „Titel und Einleitung“ fest.',
    multiline: true,
  })

const imagesField = () =>
  fields.array(
    fields.object({
      image: fields.image({
        label: 'Bild',
        description: 'Pixelbild (kein SVG), wird auf Spaltenbreite skaliert.',
        directory: `${homepageBasePath}/images`,
        publicPath: '../../content/homepage/images',
        validation: { isRequired: true },
      }),
      alt: fields.text({
        label: 'Alternativtext',
        description: 'Beschreibt das Bild für Screenreader.',
      }),
      copyright: fields.text({
        label: 'Quellennachweis',
        description: 'Erscheint klein unter dem Bild.',
      }),
    }),
    {
      label: 'Bilder (max. 5)',
      description: 'Erscheinen rechts neben dem Text, untereinander.',
      itemLabel: (props) => props.fields.alt.value || 'Bild',
      validation: { length: { max: 5 } },
    },
  )

const sectionFields = (label: string, description?: string) =>
  fields.object(
    { active: activeField(), title: titleField(), intro: introField() },
    { label, description },
  )

const homepageMdx = (label: string, description?: string) =>
  fields.mdx({
    label,
    description,
    components: mdxBlocks('homepage'),
    options: { image: false },
  })

// Keystatic shows fields in key order, so keys follow the page order
export const keystaticOnepagerHomepageConfig = singleton({
  ...keystaticHomepageConfig,
  label: 'Bereiche & Texte',
  schema: {
    title: fields.text({
      label: 'Seitentitel',
      description: 'Titel im Browser-Tab und in Suchmaschinen. Erscheint nicht auf der Seite.',
      validation: { isRequired: true },
    }),
    introLayout: fields.select({
      label: 'Titel und Einleitung',
      description: 'Gilt für alle Bereiche. Auf dem Handy steht der Text immer unter dem Titel.',
      options: introLayouts.map((value) => ({ label: introLayoutLabels[value], value })),
      defaultValue: 'beside',
    }),
    overview: fields.object(
      { active: activeField(), title: titleField(), intro: introField(), images: imagesField() },
      { label: 'Bereich: Projektübersicht', description: 'Der Text links folgt direkt darunter.' },
    ),
    bodyBeforeQuotes: homepageMdx(
      'Bereich Projektübersicht: Text links',
      'Erscheint links im Bereich Projektübersicht.',
    ),
    quotes: sectionFields('Bereich: Zitate', entriesIn('Zitate')),
    bodyAfterQuotes: homepageMdx(
      'Inhalt unterhalb der Zitate',
      'Eigener Bereich ohne Überschrift. Erscheint nur, wenn hier Text steht.',
    ),
    route: fields.object(
      {
        active: activeField(),
        title: titleField(),
        intro: introField(),
        images: imagesField(),
        showCards: fields.checkbox({
          label: 'Abschnitte als Cards zeigen',
          description: 'Ausgeschaltet stehen die Abschnitte nur in der Karte.',
          defaultValue: true,
        }),
      },
      { label: 'Bereich: Route & Abschnitte', description: entriesIn('Abschnitte') },
    ),
    bodyRoute: homepageMdx(
      'Bereich Route: Text links (optional)',
      'Steht unter Titel und Einleitung, die Bilder rechts daneben.',
    ),
    map: sectionFields(
      'Bereich: Karte',
      'Die Linien kommen aus dem Trassenscout. Die Detailansicht zeigt die Texte aus „Abschnitte“.',
    ),
    facts: sectionFields('Bereich: Kennzahlen', entriesIn('Kennzahlen')),
    timeline: fields.object(
      { active: activeField(), title: titleField(), images: imagesField() },
      { label: 'Bereich: Zeitplan', description: entriesIn('Zeitplan') },
    ),
    bodyTimeline: homepageMdx('Bereich Zeitplan: Einleitung (optional)'),
    participation: fields.object(
      {
        active: activeField(),
        title: titleField(),
        intro: introField(),
        download: fields.file({
          label: 'Download',
          description: 'Datei für den Button unter der Einleitung, z. B. die Rohdaten.',
          directory: 'public/downloads/participation',
          publicPath: '/downloads/participation/',
        }),
        downloadLabel: fields.text({ label: 'Download: Button-Text' }),
        facts: fields.array(
          fields.object({
            fact: fields.text({ label: 'Zahl', validation: { length: { min: 1 } } }),
            subline: fields.text({ label: 'Bezeichnung' }),
            description: fields.text({ label: 'Text' }),
          }),
          { label: 'Kennzahlen', itemLabel: (props) => props.fields.fact.value },
        ),
        images: imagesField(),
      },
      { label: 'Bereich: Bürgerbeteiligung' },
    ),
    bodyParticipation: homepageMdx(
      'Bereich Bürgerbeteiligung: Text links (optional)',
      'Steht unter den Kennzahlen, die Bilder rechts daneben.',
    ),
    faq: sectionFields('Bereich: FAQ', entriesIn('FAQ')),
    news: fields.object(
      {
        active: activeField(),
        title: titleField(),
        variant: fields.select({
          label: 'Darstellung',
          description:
            'Linkliste: Links statt der Einleitung. Cards: Meldungen als Cards mit Datum und Text.',
          options: newsVariants.map((value) => ({ label: newsVariantLabels[value], value })),
          defaultValue: 'links',
        }),
        intro: fields.text({
          label: 'Einleitung',
          description: 'Nur bei der Darstellung „Cards“. Bei der Linkliste stehen dort die Links.',
          multiline: true,
        }),
        items: fields.array(
          fields.object({
            label: fields.text({
              label: 'Titel',
              description: 'Linktext in der Linkliste, Überschrift auf der Card.',
              validation: { isRequired: true },
            }),
            href: fields.url({
              label: 'URL',
              description: 'Externer Link, öffnet in neuem Tab. Auf der Card: „Weiterlesen“.',
              validation: { isRequired: true },
            }),
            date: fields.text({
              label: 'Datum',
              description:
                'Z. B. April 2025. In der Linkliste vor dem Titel, auf der Card darüber.',
            }),
            text: fields.text({
              label: 'Text',
              description: 'Nur bei der Darstellung „Cards“.',
              multiline: true,
            }),
          }),
          {
            label: 'Meldungen',
            itemLabel: (props) => `${props.fields.label.value} (${props.fields.href.value})`,
          },
        ),
      },
      { label: 'Bereich: Aktuelles' },
    ),
    sponsors: sectionFields('Bereich: Gefördert und unterstützt durch', entriesIn('Förderer')),
    partners: sectionFields('Bereich: Projektpartner & Beteiligte', entriesIn('Projektpartner')),
  },
})

export const heroBasePath = 'src/content/homepageHero'

export const keystaticOnepagerHeroConfig = singleton({
  ...keystaticHomepageHeroConfig,
  label: 'Kopfbereich',
  schema: {
    layout: fields.select({
      label: 'Darstellung',
      options: heroLayouts.map((value) => ({ label: heroLayoutLabels[value], value })),
      defaultValue: 'background',
    }),
    showLogo: fields.checkbox({
      label: 'Logo statt Name',
      description:
        'Zeigt oben das Website-Logo (Startseite → Website Logo) statt des Projektnamens.',
      defaultValue: false,
    }),
    showMenu: fields.checkbox({
      label: 'Menü anzeigen',
      description:
        'Sprunglinks zu den Bereichen oben im Kopfbereich. Mit Bild im Hintergrund nur einschalten, wenn es dort ruhig genug ist.',
      defaultValue: false,
    }),
    title1: fields.text({
      label: 'Projekttitel',
      validation: { length: { min: 1, max: 80 } },
    }),
    title2: fields.text({
      label: 'Beschreibung',
      multiline: true,
      validation: { length: { max: 160 } },
    }),
    image: fields.image({
      label: 'Bild',
      description:
        'Querformat, mindestens 1500px breit. (Pixel, kein SVG!) Bei „Text links, Bild rechts“ ist auf großen Bildschirmen der rechte Teil zu sehen, links wird etwas abgeschnitten.',
      directory: heroBasePath,
      publicPath: '../../content/homepageHero',
      validation: { isRequired: true },
    }),
    imageCopyright: keystaticHomepageHeroConfig.schema.imageCopyright,
  },
})

export const quotesBasePath = 'src/content/homepageQuotes'

export const keystaticOnepagerQuotesConfig = collection({
  ...keystaticHomepageQuotesConfig,
  label: 'Zitate',
  columns: undefined,
  schema: {
    ...keystaticHomepageQuotesConfig.schema,
    image: fields.image({
      label: 'Bild',
      description:
        'Optional. Ohne Foto erscheint nur das Zitat. Format 500x500px (Pixel, kein SVG!).',
      directory: quotesBasePath,
      publicPath: '../../content/homepageQuotes',
    }),
  },
})

export const partnersBasePath = 'src/content/logosPartners'

// Text under the logo on Projektpartner and Förderer cards
const logoTextFields = (kind: string) => ({
  name: fields.text({
    label: 'Name',
    description: `Sobald ein ${kind} eine Rolle oder Beschreibung hat, zeigen alle Cards Text unter dem Logo. Ohne Name steht dort der Alt-Text.`,
  }),
  role: fields.text({ label: 'Rolle/Zuständigkeit', description: 'Erscheint unter dem Namen.' }),
  description: fields.text({
    label: 'Beschreibung',
    description: 'Erscheint unter der Rolle.',
    multiline: true,
  }),
})

const partnerSchema = keystaticLogosPartnersConfig.schema

export const keystaticOnepagerPartnersConfig = collection({
  ...keystaticLogosPartnersConfig,
  label: 'Projektpartner',
  columns: ['position'],
  schema: {
    imageAlt: partnerSchema.imageAlt,
    position: partnerSchema.position,
    image: partnerSchema.image,
    href: partnerSchema.href,
    ...logoTextFields('Partner'),
  },
})

export const sponsorsBasePath = 'src/content/logosSponsors'

const sponsorSchema = keystaticLogosSponsorsConfig.schema

export const keystaticOnepagerSponsorsConfig = collection({
  ...keystaticLogosSponsorsConfig,
  label: 'Förderer',
  columns: ['position'],
  schema: {
    imageAlt: sponsorSchema.imageAlt,
    position: sponsorSchema.position,
    image: sponsorSchema.image,
    href: sponsorSchema.href,
    ...logoTextFields('Förderer'),
  },
})

const IN_PANEL = 'Erscheint in der Detailansicht auf der Karte.'
const ON_CARD_AND_PANEL =
  'Erscheint auf der Card unter „Route & Abschnitte“ und in der Detailansicht auf der Karte.'

const segmentSchema = keystaticRoutesegmentsConfig.schema

export const keystaticOnepagerRoutesegmentsConfig = collection({
  ...keystaticRoutesegmentsConfig,
  columns: ['title', 'position', 'tsSlug'],
  schema: {
    title: segmentSchema.title,
    position: fields.number({
      label: 'Reihenfolge',
      description:
        'Kleinere Zahl steht weiter vorne. Tipp: 10er-Sprünge, damit später Abschnitte dazwischen passen.',
      validation: { isRequired: true },
    }),
    tsSlug: fields.relationship({
      label: 'Trassenscout-Planungsabschnitt',
      description:
        'Linie dieses Abschnitts auf der Karte. Jeder Planungsabschnitt bekommt eine eigene Card und gehört höchstens zu einem Abschnitt. Nur verknüpfte Linien sind klickbar und öffnen die Detailansicht.',
      collection: 'routegeometries',
    }),
    teaser: fields.text({ label: 'Kurztext', description: ON_CARD_AND_PANEL, multiline: true }),
    operator: fields.text({ label: 'Baulastträger', description: ON_CARD_AND_PANEL }),
    length: fields.text({
      label: 'Länge',
      description: `${ON_CARD_AND_PANEL} Leer lassen, dann kommt sie aus der Trassenscout-Linie.`,
    }),
    participants: fields.text({ label: 'Beteiligt', description: ON_CARD_AND_PANEL }),
    customLabel: fields.text({
      label: 'Freies Feld: Bezeichnung',
      description: `${ON_CARD_AND_PANEL} Z. B. „Bauzeit“. Nur zusammen mit dem Wert sichtbar.`,
    }),
    customValue: fields.text({
      label: 'Freies Feld: Wert',
      description: 'Wert zum freien Feld, z. B. „2027–2028“.',
    }),
    contact: fields.text({ label: 'Ansprechpartner*in', description: IN_PANEL }),
    body: fields.mdx({
      label: 'Text',
      description: IN_PANEL,
      components: mdxBlocks('routesegments'),
      options: { image: false },
    }),
    documents: segmentSchema.documents,
    socials: segmentSchema.socials,
  },
})

export const keystaticOnepagerFaqsConfig = collection({
  ...keystaticFaqsConfig,
  label: 'FAQ',
  columns: ['title', 'order'],
  schema: {
    title: keystaticFaqsConfig.schema.title,
    order: keystaticFaqsConfig.schema.order,
    body: fields.mdx({
      label: 'Text',
      components: mdxBlocks('faqs'),
      options: { image: false },
    }),
  },
})

export const footerBasePath = 'src/content/footer'

export const keystaticFooterConfig = singleton({
  label: 'Footer',
  path: `${footerBasePath}/`,
  schema: {
    name: fields.text({
      label: 'Projektname',
      description: 'Leer lassen für den Seitennamen aus der Konfiguration.',
    }),
    description: fields.text({
      label: 'Beschreibung',
      description:
        'Erscheint unter dem Projektnamen. Mit Beschreibung oder Kontakt wird der Footer größer.',
      multiline: true,
    }),
    contact: fields.text({
      label: 'Kontakt',
      description: 'Erscheint rechts unter „Kontakt“.',
      multiline: true,
    }),
    copyright: fields.text({
      label: 'Copyright-Inhaber',
      description: 'Das Jahr wird automatisch ergänzt.',
    }),
  },
})

export const keystaticOnepagerImprintpageConfig = singleton({
  ...keystaticImprintpageConfig,
  schema: {
    title: keystaticImprintpageConfig.schema.title,
    body: keystaticImprintpageConfig.schema.body,
  },
})

export const keystaticOnepagerPrivacypolicypageConfig = singleton({
  ...keystaticPrivacypolicypageConfig,
  schema: {
    title: keystaticPrivacypolicypageConfig.schema.title,
    body: keystaticPrivacypolicypageConfig.schema.body,
  },
})
