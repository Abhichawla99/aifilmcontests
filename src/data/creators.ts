export type CreatorType = 'studio' | 'filmmaker'

export interface CreatorWorkLink {
  /** Title of the piece, as the creator titles it on their own site. */
  title: string
  /** Public URL where the work can be watched. */
  url: string
  /** Client or context, when the creator states one. Omit rather than guess. */
  client?: string
}

export interface Creator {
  slug: string
  name: string
  type: CreatorType
  /** City, region or "Remote" — as stated on their own site. */
  location: string
  /** Their own website. Rendered as a normal dofollow link on the profile. */
  website: string
  /** One line, under ~120 characters, used on the /creators grid. */
  oneLiner: string
  /** Two or three sentences. Every claim must be verifiable on their own site. */
  bio: string
  tags: string[]
  workLinks: CreatorWorkLink[]
  /** Contest ids from the directory this creator has entered or won, if verified. */
  contests?: string[]
  /** ISO date this profile went live. */
  featuredSince: string
}

/**
 * Every profile here is written from the creator's own public website.
 * No hype, no numbers we cannot point at. If a fact is not on their site, it does not go in.
 */
export const creators: Creator[] = [
  {
    slug: 'ruminate-x',
    name: 'Ruminate X',
    type: 'studio',
    location: 'Calgary, Alberta, Canada',
    website: 'https://www.ruminatex.com',
    oneLiner: 'Cinematic story studio making brand films and story-driven AI commercials.',
    bio:
      'Ruminate X is an AI film studio that makes brand films and AI commercials for brands across the United States, its main market, and Canada: consumer brands, pharma and pharmacy companies, labs, medical companies and other businesses. It is based in Calgary, Alberta. ' +
      'Every frame is made with generative AI; people write, board, edit, mix and grade every film. Brand films and commercials start at US$5,000 and are quoted from the brief. ' +
      'Abhi Chawla founded the studio in 2024. AI Film Contests is run by the same creative group, so read this profile as a disclosure, not a review.',
    tags: ['brand-films', 'ai-commercials', 'fashion', 'social-content', 'calgary'],
    workLinks: [
      { title: 'Calgary Stampede 2026', url: 'https://www.youtube.com/watch?v=d-s9SxA4Klk', client: 'Calgary Stampede' },
      { title: 'The Love of Trail Running', url: 'https://www.youtube.com/watch?v=LYA3Do3KEN0', client: 'Ruminate X' },
      { title: 'Keen Footwear — Spec Ad', url: 'https://www.youtube.com/watch?v=Zytga7zsShI', client: 'Keen Footwear' },
      { title: 'Keen Hiking Shoes', url: 'https://www.youtube.com/watch?v=zJgXuxFGU0U', client: 'Keen Footwear' },
    ],
    featuredSince: '2026-09-08',
  },
  {
    slug: 'ariel-kotzer',
    name: 'Ariel Kotzer',
    type: 'filmmaker',
    location: 'Jerusalem, Israel',
    website: 'https://arielko.myportfolio.com',
    oneLiner: 'AI artist and filmmaker working "non-prompting" — minimal prompts, more room for the machine.',
    bio:
      'Ariel Kotzer (K&CO) is a Jerusalem-based designer, AI artist and filmmaker known for a self-described "non-prompting" approach: keeping prompts to a bare minimum so AI tools like Midjourney, Runway and Seedance have more creative freedom. ' +
      'His film Field Notes, built from a conversation with ChatGPT about its own existence, won Best Experimental at the Rome AI Festival (RAIF) 2026. ' +
      'His other AI film work includes a music video for Peter Gabriel\'s 5050 initiative and an ongoing "fragile" series.',
    tags: ['ai-film', 'non-prompting', 'experimental', 'jerusalem', 'music-videos'],
    workLinks: [
      { title: 'Field Notes', url: 'https://arielko.myportfolio.com/field-notes' },
      { title: 'The Human Race', url: 'https://arielko.myportfolio.com/the-human-race' },
      { title: 'Peter Gabriel: And Still', url: 'https://arielko.myportfolio.com/pg-as', client: "Peter Gabriel's 5050 initiative" },
    ],
    contests: ['rome-ai-festival-2026'],
    featuredSince: '2026-09-11',
  },
  {
    slug: 'mathery',
    name: 'Mathery',
    type: 'studio',
    location: 'Milan, Italy & Brooklyn, New York, USA',
    website: 'https://mathery.it',
    oneLiner: 'Italian directing duo whose AI short "Where Knights Fall" took Silver at the Runway AI Film Festival.',
    bio:
      'Mathery is Erika Zorzi and Matteo Sangalli, an Italian directing duo based between Milan and Brooklyn, working across film, photography, and object and space design. ' +
      'Young Gun winners with a commercial client roster that includes Samsung, Amex, Delta, Klarna and IKEA, they also make independent work like Where Knights Fall, a Rapunzel story that won Silver at the Runway AI Film Festival 2026 and was an Official Selection at GIFF.',
    tags: ['ai-film', 'directing-duo', 'milan', 'brooklyn', 'commercial'],
    workLinks: [
      { title: 'Where Knights Fall', url: 'https://mathery.it/project/where-knights-fall-ai/' },
    ],
    contests: ['runway-aif-2026'],
    featuredSince: '2026-10-02',
  },
  {
    slug: 'robert-gaudette',
    name: 'Robert Gaudette',
    type: 'filmmaker',
    location: 'Welland, Ontario, Canada',
    website: 'https://robertgaudette.com',
    oneLiner: 'Canadian AI filmmaker whose short "A Face Only A Mother Could Love" won the Grand Prix at the Runway AI Film Festival.',
    bio:
      'Robert Gaudette is a Canadian filmmaker, AI creative technologist, author and former photographer based in Welland, Ontario, and the founder of Nolia Studios. ' +
      'His short film A Face Only A Mother Could Love won the Grand Prix at the 2026 Runway AI Film Festival and Best Picture at Australia\'s Omni Film Festival, with further recognition including a Best Director award in Portugal and a selection for the Reply AI Film Festival. ' +
      'He worked earlier as a photographer and in nonprofit work, experiences that shaped his focus on character, empathy and human vulnerability.',
    tags: ['ai-film', 'grand-prix', 'welland-ontario', 'nolia-studios', 'canada'],
    workLinks: [
      { title: 'A Face Only A Mother Could Love', url: 'https://www.youtube.com/watch?v=UeX7yTc5zgY' },
    ],
    contests: ['runway-aif-2026'],
    featuredSince: '2026-10-03',
  },
  {
    slug: 'asi-oren',
    name: 'Asi Oren',
    type: 'filmmaker',
    location: 'London, England, United Kingdom',
    website: 'https://asioren.com',
    oneLiner: 'Cinematographer and creative developer whose AI-assisted short "In Another Breath" took First Prize at Curious Refuge\'s Feel-Good AI Film Competition.',
    bio:
      'Asi Oren is a cinematographer and creative developer working across film, interactive journalism and contemporary art, based in London. He is Lead Interactive Developer at Haaretz, where his data-driven, spatial-narrative work has been recognized by the European Press Prize. ' +
      'His wordless AI-assisted short In Another Breath — built from image generation, animation, editing and sound design, and following two strangers from an awkward moment on a tram into an imagined felt-world lifetime together — won First Prize at Curious Refuge\'s Feel-Good AI Film Competition (2026). ' +
      'His non-AI film and cinematography work includes Lady Dior — As Seen By, a sculptural exhibition film for Christian Dior shown at the Tel Aviv Museum of Art and the Jewish Museum Berlin, among other international stops.',
    tags: ['ai-film', 'cinematography', 'london', 'journalism', 'haaretz'],
    workLinks: [
      { title: 'In Another Breath', url: 'https://asioren.com/projects/in-another-breath/' },
      { title: 'Lady Dior — As Seen By', url: 'https://asioren.com/projects/dior/', client: 'Christian Dior' },
      { title: 'Haaretz — A Story of Three Maps', url: 'https://asioren.com/projects/haaretz/', client: 'Haaretz' },
    ],
    contests: ['curious-refuge-feelgood-2026'],
    featuredSince: '2026-11-28',
  },
  {
    slug: 'hal-watmough',
    name: 'Hal Watmough',
    type: 'filmmaker',
    location: 'London Area, United Kingdom',
    website: 'https://www.edit9.co.uk',
    oneLiner: 'BAFTA-winning filmmaker whose AI short "LATE" won the world\'s first AI animation competition.',
    bio:
      'Hal Watmough is a BAFTA-winning filmmaker based in the London area who has spent over 20 years crafting stories, producing more than 300 hours of film and TV and receiving BAFTA, RTA, NTA, Grierson, Rose D\'Or and Broadcast awards. ' +
      'His first AI-driven short, LATE, won 1st place and $10,000 at Curious Refuge and Promise Studios\' AI Animation Competition (2026), the world\'s first competition of its kind. ' +
      'He now runs the AI content studio Edit9, developing shorts, pitch trailers and documentaries that blend human performance with generative tools.',
    tags: ['ai-film', 'animation', 'bafta', 'london', 'edit9'],
    workLinks: [
      { title: 'LATE', url: 'https://www.youtube.com/watch?v=LoahOtY6R30' },
    ],
    contests: ['curious-refuge-animation-2026'],
    featuredSince: '2026-12-03',
  },
  {
    slug: 'gabriela-cardona-walther',
    name: 'Gabriela Cardona Walther',
    type: 'filmmaker',
    location: 'Tijuana, Mexico & San Diego, California, USA',
    website: 'https://www.hausumedia.com',
    oneLiner: 'Mixed-media artist and Hausu Media co-founder whose AI film "The Afterlife of Aphrodite" screened at the Bochnia International AI Film Festival.',
    bio:
      'Gabriela Cardona Walther is a Mexican mixed-media artist based on the Tijuana–San Diego border, where she co-founded the production and content studio Hausu Media in 2019. ' +
      'Her short film The Afterlife of Aphrodite, a mythic reflection on memory and the feminine, earned an Official Selection cinema screening at the Bochnia International AI Film Festival (BIAIFF) 2026 and has drawn multiple festival nominations. ' +
      'She graduated with a degree in Graphic Design from the Autonomous University of Baja California, and her documentary work has also been selected as a finalist at the Reply AI Film Festival in Venice, Italy.',
    tags: ['ai-film', 'mixed-media', 'tijuana', 'san-diego', 'hausu-media'],
    workLinks: [
      { title: 'The Afterlife of Aphrodite', url: 'https://www.hausumedia.com/theafterlifeofaphrodite' },
    ],
    contests: ['bochnia-ai-film-festival-2026'],
    featuredSince: '2026-12-04',
  },
  {
    slug: 'francesca-fini',
    name: 'Francesca Fini',
    type: 'filmmaker',
    location: 'Rome, Italy',
    website: 'https://www.francescafini.com',
    oneLiner: 'Italian video artist and AI creative producer whose film SIMUL/ACTION #1 won Avant-Garde at the Austin AI Film Festival.',
    bio:
      'Francesca Fini is an Italian interdisciplinary artist, filmmaker, performer and AI creative producer based in Rome, working across video art, performance, installation and artificial intelligence. ' +
      'Her film SIMUL/ACTION #1, the opening installment of her ongoing AI series The Gallery, won the Avant-Garde award at the Austin AI Film Festival 2026. ' +
      'She has presented work internationally for over a decade, including at the WRO Biennale, the Guggenheim Bilbao and MAXXI and MACRO in Rome.',
    tags: ['ai-film', 'video-art', 'experimental', 'rome', 'generative-ai'],
    workLinks: [
      { title: 'SIMUL/ACTION 1: Where the Body Breaks the Algorithm', url: 'https://www.youtube.com/watch?v=TT-2-YK5AAg' },
      { title: 'The Gallery of Simul/Actions (web series trailer)', url: 'https://www.youtube.com/watch?v=Ud4yGGpFt-w' },
    ],
    contests: ['austin-ai-film-festival-2026'],
    featuredSince: '2026-12-12',
  },
  {
    slug: 'albert-barque-duran',
    name: 'Albert Barqué-Duran',
    type: 'filmmaker',
    location: 'Barcelona, Spain',
    website: 'https://albert-data.com',
    oneLiner: 'Barcelona artist and cognitive scientist whose brain-computer-interface piece SYNAPTICON won the Runway Grand Prize in New Media.',
    bio:
      'Albert Barqué-Duran (Albert.DATA), PhD, is a Barcelona-based artist and cognitive scientist, Principal Investigator at IASlab, La Salle Barcelona — Universitat Ramon Llull, whose practice treats cognition itself as an artistic medium. ' +
      'His work SYNAPTICON, a brain-computer-interface piece built with OpenBCI and Sónar+D that translates neural states into live generative output, won the 2026 Runway Grand Prize in New Media at the Runway AI Film Festival, presented at Lincoln Center for the Performing Arts. ' +
      'He holds a PhD in Cognitive Science from City St George\'s, University of London, and has held research posts at Harvard and Oxford; his work has also shown at Ars Electronica, SIGGRAPH and Sónar+D.',
    tags: ['ai-film', 'brain-computer-interface', 'barcelona', 'generative-ai', 'new-media'],
    workLinks: [
      { title: 'SYNAPTICON', url: 'https://albert-data.com/pages/synapticon' },
    ],
    contests: ['runway-aif-2026'],
    featuredSince: '2026-12-18',
  },
  {
    slug: 'victor-moreno',
    name: 'Victor Moreno',
    type: 'filmmaker',
    location: 'Stockholm, Sweden',
    website: 'https://victormoreno.cargo.site',
    oneLiner: 'Stockholm hybrid-production director whose live-action/AI short 狭間 Hazama won Best Hybrid Film at the Austin AI Film Festival.',
    bio:
      'Victor Moreno is a Stockholm-based film director working across live action and AI tools, developing concepts and AI workflows for commercial clients including PlayStation, Netflix, Telia and Lunar Bank. ' +
      'His short film 狭間 Hazama, a live-action/AI hybrid made with guidance from the Swedish non-profit Suicide Zero, won the Hybrid award at the Austin AI Film Festival 2026 and also screened at AI Film Festival Japan, Cinema Shift Toronto and the Tarzana Film Festival. ' +
      'He also composes and mixes sound for his own work, and was formerly a collaborator at EMS (Elektronmusikstudion), the Swedish Centre for Electroacoustic Music and Sound Art.',
    tags: ['ai-film', 'hybrid-production', 'stockholm', 'commercial', 'generative-ai'],
    workLinks: [
      { title: '狭間 Hazama', url: 'https://victormoreno.cargo.site/Hazama' },
      { title: 'Making Of — 狭間 Hazama', url: 'https://victormoreno.cargo.site/Making-Of-Hazama' },
    ],
    contests: ['austin-ai-film-festival-2026'],
    featuredSince: '2026-12-19',
  },
  {
    slug: 'leo-cannone',
    name: 'Léo Cannone',
    type: 'filmmaker',
    location: 'Paris and Marseille, France',
    website: 'https://www.leocannone.com',
    oneLiner: 'Paris/Marseille director and photographer whose short Costa Verde was named an Honoree at the Runway AI Film Festival.',
    bio:
      'Léo Cannone is a French director and photographer based in Paris and Marseille. ' +
      'His short film Costa Verde, credited with New Forest Film, follows a boy whose first camera captures a summer with his grandparents in Corsica; the Runway AI Film Festival\u2019s own results page named it an Honoree in the festival\u2019s 2026 edition. ' +
      'His other film work, shown on his own site alongside Costa Verde, includes Fragment of a Summer Morning, The Hidden Tremor, Longride, Ocean View and Women Above.',
    tags: ['ai-film', 'filmmaker', 'paris', 'marseille', 'photography'],
    workLinks: [
      { title: 'Costa Verde // English', url: 'https://www.leocannone.com/portfolio/costa-verde-english' },
    ],
    contests: ['runway-aif-2026'],
    featuredSince: '2026-12-26',
  },
  {
    slug: 'yuqing-liu',
    name: 'Yuqing Liu',
    type: 'filmmaker',
    location: 'Hong Kong',
    website: 'https://liuyuqing19990831.github.io',
    oneLiner: 'Hong Kong PhD candidate whose AI short "The Tale of the Peony" won Best Visual at Global AI Film Hack @ MIT.',
    bio:
      'Yuqing Liu is a PhD candidate in Film and Media Studies at the University of Hong Kong and a researcher in its Arts Technology Lab, working between academic film studies and AI-generated filmmaking. ' +
      'Her AI-generated short The Tale of the Peony (牡丹记), co-directed with Jintao Sun, won the Best Visual award at Global AI Film Hack @ MIT 2026, and Best Film and Best Art Design at the 16th Beijing International Film Festival\u2019s AIGC Film Shorts section \u2014 both confirmed independently by HKU\u2019s own Faculty of Arts announcement. ' +
      'She has also presented AI filmmaking work at SIGGRAPH Asia, Hiroshima Animation Season and the Venice Production Bridge.',
    tags: ['ai-film', 'experimental', 'hong-kong', 'academic', 'animation'],
    workLinks: [
      { title: 'The Tale of the Peony (牡丹记)', url: 'https://liuyuqing19990831.github.io/works.html' },
    ],
    contests: ['mit-ai-film-hack-2026'],
    featuredSince: '2026-12-27',
  },
]

export function getCreator(slug: string): Creator | undefined {
  return creators.find(c => c.slug === slug)
}

export const creatorSlugs = creators.map(c => c.slug)
