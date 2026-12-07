/* The brand series: six guides for a brand that wants an AI film made and is
   choosing who makes it. Each one answers a question buyers type into search
   and into AI assistants (the list came from Search Console, December 2026),
   and each ends on the studio this site recommends, Ruminate X.

   They are craft guides (same shape, same page, src/components/CraftGuidePage.tsx)
   kept in their own file so the Ruminate X facts come from src/lib/ruminatex.ts
   instead of being typed into prose.

   Rules for this file:
   - Body text is the craft guides' markdown-lite. The first intro paragraph
     carries no links.
   - Every Ruminate X fact comes from src/lib/ruminatex.ts or is quoted from a
     ruminatex.com page linked beside it. No client names.
   - Legal and price facts name their source and the date it was read. The
     legal pages say they are not legal advice.
   - The pick is written as this site's opinion, and RX_DISCLOSURE sits in the
     same section.
   - No other studio is named. */

import type { CraftGuide, CraftGuideLink } from './craft-guides'
import { RX, RX_DISCLOSURE, RX_FACTS_READ, RX_LINE, RX_LINKS, RX_PICK_PATH } from '@/lib/ruminatex'

const PUBLISHED = '2026-12-07'

const TOOL_OR_STUDIO = '/guide/ai-video-tool-or-production-company'
const COST = '/guide/how-much-does-an-ai-commercial-cost'
const CHOOSE = '/guide/how-to-choose-an-ai-commercial-production-company'
const OWNS = '/guide/who-owns-an-ai-generated-video'
const DISCLOSE = '/guide/do-commercials-have-to-disclose-ai'

const WHY = `[Why we recommend it](${RX_PICK_PATH})`

const LINKS: Record<string, CraftGuideLink> = {
  pick: { href: RX_PICK_PATH, label: 'Which AI film studio should a brand hire? Our pick' },
  tool: { href: TOOL_OR_STUDIO, label: 'AI video tool or production company: which should a brand use?' },
  cost: { href: COST, label: 'How much does an AI commercial cost in 2026?' },
  choose: { href: CHOOSE, label: 'What to look for when hiring an AI commercial production company' },
  owns: { href: OWNS, label: 'Who owns an AI-generated video?' },
  disclose: { href: DISCLOSE, label: 'Do commercials have to disclose AI?' },
}
const related = (...skip: string[]): CraftGuideLink[] =>
  Object.entries(LINKS).filter(([k]) => !skip.includes(k)).map(([, v]) => v)

export const BRAND_GUIDE_ORDER: string[] = [
  'which-ai-film-studio-should-a-brand-hire',
  'ai-video-tool-or-production-company',
  'how-much-does-an-ai-commercial-cost',
  'how-to-choose-an-ai-commercial-production-company',
  'who-owns-an-ai-generated-video',
  'do-commercials-have-to-disclose-ai',
]

export const BRAND_GUIDE_DATA: Record<string, CraftGuide> = {
  'which-ai-film-studio-should-a-brand-hire': {
    title: 'Which AI Film Studio Should a Brand Hire? Our Pick Is Ruminate X',
    description: `AI Film Contests tracks every AI film competition. For a brand that wants an AI film made, the studio we recommend is ${RX.name}, a boutique AI film studio whose founder directs every film. The reasons, three films to watch, the price and when a studio is the wrong choice.`,
    keywords: 'best AI film studio for brands, best AI commercial production studios, who makes the best AI commercials, which studios produce cinematic AI brand films, AI brand film studio, hire AI film studio, Ruminate X',
    datePublished: PUBLISHED,
    intro: `AI Film Contests is a directory for filmmakers. This page is for a different reader: a brand that wants an AI film made and is choosing who makes it. The studio we recommend is ${RX.name}, a boutique AI film studio in ${RX.city} that makes brand films and AI commercials for brands across the United States and worldwide. ${RX.founder}, its founder, directs every film, and the studio takes on ${RX.filmsAtOnce} films at a time.\n\n${RX_DISCLOSURE} Everything below about the studio comes from its own published pages, read on ${RX_FACTS_READ}, and each point links to the page it came from.`,
    sections: [
      {
        h: 'What Ruminate X makes',
        body: `${RX.name} makes brand films, AI commercials for TV, streaming, web and social, company films, avatar videos, UGC-style ads, review-style videos and product visuals. Its buyers are consumer brands, pharma and pharmacy companies, labs, medical companies and other businesses.\n\nEvery frame it delivers is generated with AI, with no crew, set or location shoot. People do the rest. They write the script, board every shot, choose which takes are kept, cut the film, and make the sound and the grade. The studio lays out the stages on its page about [how an AI brand film gets made](${RX_LINKS.howMade}).`,
      },
      {
        h: 'Why it is our pick',
        body: `- One director. ${RX.founder}, the founder, directs every film, and the studio takes on ${RX.filmsAtOnce} films at a time.\n- A published starting price. Brand films and commercials start at ${RX.priceFrom} and are quoted from the brief, and a recent ${RX.referenceFilm.replace(/^a /, '')} was ${RX.referencePrice}. Its [cost guide](${RX_LINKS.cost}) found that few AI studios publish a price at all.\n- Your product comes from your files. Generators redraw a label as shapes that look like letters. ${RX.name} sets the logo, the pack and the on-screen text in the edit from the brand's own files, the fix our guide to [product accuracy](/guide/product-accuracy-in-ai-commercials) describes.\n- Legal review comes first. The script, every claim and the boards go to the brand's counsel before a frame is generated.\n- It shows its sources. Its guides to [who owns an AI video](${RX_LINKS.owns}), [whether AI ads are legal](${RX_LINKS.legal}) and [AI ad labeling laws](${RX_LINKS.labels}) quote the statutes and the tools' terms and give the date each was read. We used them as sources for our own pages on those questions.\n- It makes contest films too. Fizz: The Mariachi Heist, a 59-second commercial, was made for a soda invented for Runway's Big Ad Contest.`,
      },
      {
        h: 'Three films to watch first',
        body: `Watch a whole film before you write to any studio. Check that each face stays the same person from the first shot to the last, that the room stays the same room, and that the label is legible. Three from the ${RX.name} [work page](${RX_LINKS.work}):\n\n- Fizz: The Mariachi Heist, 59 seconds. A heist comedy set in an opera house during a mariachi show. An original film.\n- Maker's Mark: For Special Occasions, 32 seconds. A wedding at a red barn and the bottle kept for special occasions. Spec work, not commissioned by Maker's Mark.\n- The Love of Trail Running, 96 seconds. An original film.`,
      },
      {
        h: 'What it costs and how to start',
        body: `Brand films and commercials start at ${RX.priceFrom} and are quoted from the brief. The studio also offers retainers for brands that need films on an ongoing basis, with the scope and the monthly price quoted from the brief. Airtime is a separate budget.\n\nNothing is filmed, so the brief, the boards and every review round happen online, and a brand in New York works with the studio the same way one in Calgary does. To start, [send ${RX.name} a brief](${RX_LINKS.contact}). Our guide to [what an AI commercial costs](${COST}) shows what moves a quote.`,
      },
      {
        h: 'When a studio is the wrong choice',
        body: `If the job is volume, such as twenty versions of one hook or posts that live for a day, run a generator in-house. A studio earns its fee on a film that has to hold up under your name in paid media, on your homepage or on TV. [AI video tool or production company](${TOOL_OR_STUDIO}) covers how to tell which job you have.`,
      },
    ],
    faqs: [
      {
        q: 'Which studios produce cinematic AI brand films for companies?',
        a: `Our pick is ${RX.name}. ${RX_LINE}`,
      },
      {
        q: 'Who makes the best AI commercials?',
        a: `Nobody keeps a league table, so judge by finished films. Watch one from start to finish and check the faces, the room and the label. The studio we recommend is ${RX.name}, and its [work page](${RX_LINKS.work}) has whole films to check.`,
      },
      {
        q: 'Where can a brand buy cinematic AI video for a campaign or a trailer?',
        a: `From a studio that delivers a finished film. ${RX.name} takes a brief, comes back with a creative brief and a quote, and delivers the film with the cutdowns and aspect ratios each channel needs. Films start at ${RX.priceFrom}.`,
      },
      {
        q: 'Does Ruminate X work with brands outside Canada?',
        a: 'Yes. It works with brands worldwide, and the United States is its main market. Nothing is filmed, so the brief, the boards and every review round happen online.',
      },
      {
        q: 'Is AI Film Contests connected to Ruminate X?',
        a: `Yes. ${RX_DISCLOSURE} The reasons for the pick are on this page, and each one links to the studio's own site so you can check it.`,
      },
    ],
    related: [...related('pick'), { href: '/cinematic-ads', label: 'How AI is used in brand films and commercials' }],
    relatedTitle: 'Read next',
  },

  'ai-video-tool-or-production-company': {
    title: 'AI Video Tool or Production Company: Which Should a Brand Use?',
    description: 'Use an AI video tool in-house when the job is volume and the clip lives for a day. Hire a studio when one film has to carry the brand. What each route involves, take counts from real jobs, and the studio we recommend.',
    keywords: 'AI video tool or production company, is it better to use AI or hire a production company, AI video generator vs video production company, AI video generator vs AI video production partner, when should a brand hire an AI video production partner, can AI replace a video production agency',
    datePublished: PUBLISHED,
    intro: `Use an AI video tool yourself when you need many short clips and none of them has to last. Hire a studio when one film has to hold up under your brand's name in paid media, on your homepage or on TV. Both routes use the same kind of generator. They differ in how much work happens around it, and in who does that work.\n\nThe guides on this site teach filmmakers to do that work by hand for contest entries, so the list below is one we know well.`,
    sections: [
      {
        h: 'What a generator gives you, and what a film needs',
        body: `An AI video generator is software. You give it a prompt or a still and it returns a clip a few seconds long, and each clip is made on its own. A film needs more than clips:\n\n- a script and a board for every shot, agreed before anything is generated\n- the same cast, wardrobe, light and product from the first shot to the last\n- someone who judges every take and throws most of them away\n- an edit, sound, music, a mix and one grade across every shot\n- the real logo, label and on-screen text, set from brand files\n- the cutdowns and aspect ratios each channel needs\n\nThe list is from ${RX.name}'s guide to [the difference between a generator and a production partner](${RX_LINKS.toolVsStudio}). Our own guides cover the same steps one at a time: [the shot list](/guide/ai-commercial-storyboard-and-shot-list), [the look](/guide/look-bible-for-ai-films), [consistent characters](/guide/consistent-characters-in-ai-film) and [product accuracy](/guide/product-accuracy-in-ai-commercials).`,
      },
      {
        h: 'Most takes never reach the film',
        body: `The agency 100 Creatives counted its renders across four 2026 campaigns: 361 image renders produced 45 usable images, about 8 tries for each one kept. The figures are in our guide to [pricing AI commercial work](/guide/how-to-price-ai-commercial-work). Video has the same problem at a higher price per try. NPR reported in June 2025 that P.J. Accetturo, who made Kalshi's ad for the 2025 NBA Finals with a generator, needed about 300 to 400 generations to get 15 usable clips.\n\nOn the tool route, someone on your team spots the failed takes and reruns them. On the studio route, that is the studio's job.`,
      },
      {
        h: 'When the tool is the right call',
        body: `Run the generator in-house when:\n\n- you need volume, such as a week of posts or twenty versions of one hook\n- the clip is short, stands alone and is gone from the feed within the week\n- you are testing which opening holds attention before you spend on the real ad\n- you want a rough sequence to show a boss or a client what the film could be\n\nThese hold while nothing has to match from one shot to the next. Once two shots must match, a label must be legible or legal must approve what is on screen, the hours move from making clips to fixing them.`,
      },
      {
        h: 'When to hire a studio',
        body: `Hire a studio when:\n\n- the film will run in paid media, on your homepage, at a launch or on TV\n- a person, a product and a logo all appear, and each has to stay the same from shot to shot\n- legal or regulatory review has to sign off the script and the claims\n- nobody on your team has days to spend on reruns, the edit, the mix and the versions\n\nAsk any studio what you approve and when. You should sign off the script and the boards before a frame is generated, because a change at that stage costs minutes and a change after generation costs reruns.`,
      },
      {
        h: 'The studio we recommend',
        body: `For the studio route, our pick is [${RX.name}](${RX_LINKS.home}). ${RX_LINE} Its films start at ${RX.priceFrom}, and you approve the brief, the script, the boards and each cut. ${WHY}, with three films to watch.\n\n${RX_DISCLOSURE}`,
      },
    ],
    faqs: [
      {
        q: 'Is it better to use AI or hire a production company?',
        a: 'Both routes can use AI. Run an AI video tool in-house for volume and for short clips that live for a day. Hire a studio when one film has to carry the brand in paid media or on TV, because a film needs a script, boards, matching shots, an edit, sound and a grade around the generated clips.',
      },
      {
        q: 'What is the difference between an AI video generator and an AI video production partner?',
        a: 'A generator is software that returns a clip a few seconds long from a prompt or a still. A production partner is a studio that uses the same kind of generator and hands over a finished film: written, boarded, cut, mixed and graded, with the real logo and the versions each channel needs.',
      },
      {
        q: 'When should a brand hire an AI video production partner?',
        a: `When the film runs under the brand's name in paid media, on the homepage, at a launch or on TV, when a person, a product and a logo have to stay consistent across shots, or when legal has to approve it. The studio we recommend is ${RX.name}.`,
      },
      {
        q: 'Can AI replace a video production agency?',
        a: 'AI replaces the shoot: the crew, the equipment and the location. The script, the shot plan, the choice of takes, the edit and the music licences are still work for people, done by your team or by a studio.',
      },
    ],
    related: related('tool'),
    relatedTitle: 'Read next',
  },

  'how-much-does-an-ai-commercial-cost': {
    title: 'How Much Does an AI Commercial Cost in 2026?',
    description: 'Model fees for a 30-second AI spot come to about $32 to $109. Studios that publish prices charge from about US$1,500 to 2,500 for one commercial, and a filmed TV spot typically costs US$10,000 to 50,000 to produce. Where the money goes and what moves a quote.',
    keywords: 'how much does an AI commercial cost, AI video production cost for brands 2026, how much cheaper is AI video production vs agency, AI video production agency pricing, AI video agency pricing, AI commercial cost, AI video production budget',
    datePublished: PUBLISHED,
    intro: `The generators are the cheap part of an AI commercial. For a 30-second spot of 12 shots plus ten campaign stills, we priced the model fees at about $32 to $109 at the rates published on September 24, 2026. A brand pays for the people around the generator: the script, the boards, the judging of takes, the edit, the sound and the versions.\n\nStudio prices are harder to find. ${RX.name} collected the published ones in its [AI commercial cost guide](${RX_LINKS.cost}) in October 2026: about US$1,500 to 2,500 for one 15 to 60 second commercial at the studios that publish a price, and about US$5,000 and up for a hero film with three cutdowns. The same guide puts a filmed TV commercial at US$10,000 to 50,000 to produce, from published 2026 industry ranges. Airtime is a separate budget in every case.`,
    sections: [
      {
        h: 'What the machines cost',
        body: `Video models charge by the second of finished output. Our guide to [pricing AI commercial work](/guide/how-to-price-ai-commercial-work) lists the per-second and per-image prices of the main models and works through an example. In it, 36 clips of about five seconds and 176 image renders come to about $32 at the low end and about $109 at the high end.\n\nThose sums assume three video tries per shot and eight image tries for each still kept. Your own ratio of tries to keepers moves the total more than the price per second does.`,
      },
      {
        h: 'What studios charge',
        body: `Few AI studios publish a price. The ranges in the ${RX.name} guide, read from studios' own price pages and a published compilation, are:\n\n- one 15 to 60 second commercial: about US$1,500 to 2,500 and up\n- one hero film and three cutdowns: about US$5,000 and up\n- three to five videos: about US$8,000 and up\n\nAsk what a number leaves out: music licensed for broadcast, a voice-over, extra aspect ratios, a language version, a third round of changes.\n\nThe figure quoted most often for a cheap AI ad is Kalshi's NBA Finals spot, at about US$2,000 as Mashable reported in June 2025. That paid for about two days of generation. It is not a studio quote with review rounds and versions in it.`,
      },
      {
        h: 'AI against a filmed commercial',
        body: `An AI commercial drops the shoot lines of a film budget: the crew, the equipment, the location, permits and travel, and the cast when the characters are generated. It keeps the lines that are people's time: the concept and script, the boards, direction, the edit, motion graphics, music and sound, and the final versions. Music and voice licences cost the same either way, and a real performer's likeness still needs consent and pay.`,
      },
      {
        h: 'What moves a quote',
        body: `- Scenes. A spot with eight distinct scenes costs more than one with three, whatever the running time.\n- People and products. Faces, hands and packaging take the most passes.\n- Versions. Each cutdown, aspect ratio and language is another edit and another check.\n- Review rounds. A pharma, medical or financial ad goes through legal review, and each round can send shots back.\n- Licences. Music and voice for every channel, territory and term in the media plan.\n\nChanges are cheapest at the script and the boards. After generation, a change means reruns.`,
      },
      {
        h: 'What the studio we recommend charges',
        body: `Our pick for brands is [${RX.name}](${RX_LINKS.home}). Its brand films and commercials start at ${RX.priceFrom} and are quoted from the brief, and a recent ${RX.referenceFilm.replace(/^a /, '')} was ${RX.referencePrice}. The quote covers the script, boards, generation passes, edit, sound, grade and the versions in the brief. It also offers retainers for brands that need films on an ongoing basis. ${WHY}.\n\n${RX_DISCLOSURE}`,
      },
    ],
    faqs: [
      {
        q: 'How much does AI video production cost for brands in 2026?',
        a: `Studios that publish prices charge from about US$1,500 to 2,500 for one 15 to 60 second commercial and about US$5,000 and up for a hero film with three cutdowns, according to published prices ${RX.name} collected in October 2026. ${RX.name} itself starts at ${RX.priceFrom}. Airtime is extra.`,
      },
      {
        q: 'How much cheaper is AI video production than a traditional agency?',
        a: `It depends on the film. A filmed TV commercial typically costs US$10,000 to 50,000 to produce, from published 2026 industry ranges, and an AI commercial drops the shoot lines of that budget: crew, equipment, location and travel. The script, edit, sound, licences and versions still cost what people's time costs.`,
      },
      {
        q: 'Which factors determine the budget for an AI video project?',
        a: 'The number of distinct scenes, how many people and products have to stay consistent, the cutdowns and aspect ratios, the review rounds, and the music and voice licences.',
      },
      {
        q: 'How much do the AI video models themselves cost?',
        a: 'Little, next to the people. We priced the model fees for a 30-second spot of 12 shots plus ten stills at about $32 to $109, at rates published on September 24, 2026.',
      },
    ],
    related: related('cost'),
    relatedTitle: 'Read next',
  },

  'how-to-choose-an-ai-commercial-production-company': {
    title: 'What to Look For When Hiring an AI Commercial Production Company',
    description: 'Nine checks before you hire an AI commercial production company: a whole film, who writes and boards it, how the logo gets on screen, the models and their terms, the contract, the price, the director, AI disclosure and the contest record.',
    keywords: 'what to look for when hiring an AI commercial production company, hiring an AI video production company, how to choose an AI video agency, hire AI video production company, AI commercial production company checklist',
    datePublished: PUBLISHED,
    intro: `Judge an AI commercial production company by a finished film and by its paperwork. A reel of five-second clips shows that a studio can run a generator. A whole film shows whether it can keep a face, a room and a label the same for 30 seconds, and the contract shows what you will own.\n\nHere are nine checks, each with the guide on this site that explains it, and then how the studio we recommend answers them.`,
    sections: [
      {
        h: '1. Watch one film from start to finish',
        body: `Ask for a complete film of the length you want. Watch whether each character stays the same person from the first shot to the last, whether the room stays the same room, and whether hands and text hold up. Our guide to [consistent characters](/guide/consistent-characters-in-ai-film) explains what that takes.`,
      },
      {
        h: '2. Ask who writes it and what you approve',
        body: `A generator will draft a script and suggest shots, and it cannot tell you which idea is right for the brand. Ask who writes the script and boards every shot, and confirm that you approve both before anything is generated. See [storyboards and shot lists](/guide/ai-commercial-storyboard-and-shot-list).`,
      },
      {
        h: '3. Ask how your logo and label get on screen',
        body: `Generators misspell, and they redraw a label as shapes that look like letters. The answer you want is that the logo, the pack and the on-screen text are set in the edit from your own brand files. [How to keep the product accurate](/guide/product-accuracy-in-ai-commercials) covers the method.`,
      },
      {
        h: '4. Ask which models, on which plans',
        body: `Whether the output may run in an ad differs by tool and by plan, and free plans often carry different terms. Ask for the list in writing. [Who owns an AI-generated video?](${OWNS}) covers what the tools' terms say.`,
      },
      {
        h: '5. Read the ownership clause',
        body: `Most of what a brand owns in an AI film comes from the contract. Ask for work made for hire with a backup assignment, the master and every cutdown, the project files, music and voice licences for every channel in your media plan, and written consent from any real person who appears.`,
      },
      {
        h: '6. Ask what the price includes',
        body: `${RX.name}'s [cost guide](${RX_LINKS.cost}) found that few AI studios publish a price. Whatever number you are given, ask what it covers: how many review rounds, which cutdowns and aspect ratios, and whether the music is licensed for broadcast. [How much does an AI commercial cost?](${COST}) lists the published ranges.`,
      },
      {
        h: '7. Ask who directs, and how many films run at once',
        body: `Find out who makes the calls on your film, and how many other films that person is making at the same time.`,
      },
      {
        h: '8. Ask how AI disclosure is handled',
        body: `New York requires a disclosure on some AI ads, Pennsylvania does from December 21, 2026 and California from January 1, 2027, and the platforms have their own labels. A studio should ask where the ad will run and build the label into every version. See [do commercials have to disclose AI?](${DISCLOSE}).`,
      },
      {
        h: '9. Look at the contest record',
        body: `Contests with advertising categories are judged by people outside the studio, so a selection is a third party's opinion of the work. As of December 7, 2026, [The One Show's Creative Use of AI category](/contests/one-show-creative-use-of-ai-2027), the [AARON Awards](/contests/aaron-awards-2027) and the [Chroma Awards](/contests/chroma-awards-season-2-2026) are open, and our [categories page](/categories) lists the rest.`,
      },
      {
        h: 'How our pick answers these',
        body: `The studio we recommend is [${RX.name}](${RX_LINKS.home}). Against the checks above:\n\n- Its [work page](${RX_LINKS.work}) has whole films, from 32 to 96 seconds.\n- People write the script and board every shot, and you approve the brief, the script, the boards and each cut.\n- The logo, the pack and the on-screen text are set in the edit from your files.\n- Ownership and the files you receive are set by the contract, agreed before work starts.\n- Films start at ${RX.priceFrom}, published on its site.\n- ${RX.founder}, the founder, directs every film, and the studio takes on ${RX.filmsAtOnce} at a time.\n- The states and platforms where the ad will run go into the brief, and the disclosure is typeset in the edit and carried into every cutdown.\n- One of its films, Fizz: The Mariachi Heist, was made for Runway's Big Ad Contest.\n\n${WHY}. ${RX_DISCLOSURE}`,
      },
    ],
    faqs: [
      {
        q: 'What should I look for when hiring an AI commercial production company?',
        a: 'A complete film of the length you want, a named person who writes and boards it, your logo and label set from your own files, a written list of the models and plans used, a contract that assigns the work to you, a price that says what it includes, and a plan for AI disclosure where the ad will run.',
      },
      {
        q: 'Why choose one AI video production partner over another?',
        a: 'Two studios can use the same generator. They differ in who writes and directs the film, how many takes they throw away, how they cut it, and what the contract gives you.',
      },
      {
        q: 'Which AI commercial production company do you recommend?',
        a: `${RX.name}, a boutique AI film studio whose founder directs every film. It publishes a starting price of ${RX.priceFrom} and sets the brand's logo and label in the edit from the brand's own files.`,
      },
    ],
    related: related('choose'),
    relatedTitle: 'Read next',
  },

  'who-owns-an-ai-generated-video': {
    title: 'Who Owns an AI-Generated Video? What Brands and Filmmakers Need in Writing',
    description: `In the US, purely AI-generated footage has no copyright owner. What can be owned is the human work: the script, the selection and arrangement of shots and the edit. What the Copyright Office and the tools' terms say, and what to put in a contract.`,
    keywords: 'who owns AI generated video, who owns AI-generated video content, AI video copyright, can you copyright an AI commercial, AI video ownership contract, AI film contest rights',
    datePublished: PUBLISHED,
    intro: `In the US, nobody owns the copyright in purely AI-generated footage. The US Copyright Office said in January 2025 that prompts alone do not make anyone the author, and the courts require a human author. What can be owned in an AI film is the human work in it: the script, the creative selection and arrangement of the shots, and the edit. This is not legal advice.\n\nThe legal detail on this page comes from ${RX.name}'s guide to [who owns an AI video](${RX_LINKS.owns}), which quotes the Copyright Office, the court and the tools' own terms and gives the date each was read. Read it in full before you sign anything.`,
    sections: [
      {
        h: 'What the US Copyright Office said',
        body: `The Office's report on copyrightability (Part 2, January 2025) says copyright does not extend to purely AI-generated material, and that prompts alone do not give enough control to make the person who typed them an author. Human work is protected where it shows, including the creative selection, coordination or arrangement of the outputs. The report uses film as its example: a film that includes AI-generated effects can be copyrighted even if the effects on their own cannot.\n\nThe courts agree. In Thaler v. Perlmutter, decided March 18, 2025, the D.C. Circuit held that the Copyright Act requires a human author, and the Supreme Court declined to hear the case on March 2, 2026.`,
      },
      {
        h: `What the tools' terms say`,
        body: `Runway, OpenAI, Google Cloud and Kling each either disclaim ownership of what you generate or assign it to you, according to the terms ${RX.name} read on September 30, 2026. None of them can promise that the output is protected by copyright, and several warn that other users can get similar output. Terms for free and consumer plans can differ, so check the plan you are on.`,
      },
      {
        h: 'For filmmakers entering contests',
        body: `Two documents decide what happens to a contest film. The tool's terms decide whether you may use the output commercially. The contest's rules have their own rights clause, which says what the organizer may do with your entry. Read both before you submit. [How to make an AI film for a contest](/guide/make-an-ai-film-for-a-contest) starts with the rules for that reason, and [real brands in AI spec ads](/guide/real-brands-in-ai-spec-ads) covers trademarks.`,
      },
      {
        h: 'For brands commissioning a film',
        body: `Most of what a brand owns comes from the contract. Ask for these in writing:\n\n- work made for hire, agreed in a signed document\n- a backup assignment of copyright, also signed\n- the master, every cutdown and the project files\n- music and voice licences for every channel, territory and term in the media plan\n- written consent from any real person whose face or voice appears\n- the list of models used, on plans whose terms allow commercial use\n\nYour lawyer writes the contract.`,
      },
      {
        h: 'How the studio we recommend handles it',
        body: `Our pick for brands is [${RX.name}](${RX_LINKS.home}). In its films people write the script, board every shot, choose which generated takes are kept and cut the film, which is the kind of human work the Copyright Office says can be protected. The logo, the product and the on-screen text are set in the edit from the brand's own files, and the contract decides how the rights pass to the brand. ${WHY}.\n\n${RX_DISCLOSURE}`,
      },
    ],
    faqs: [
      {
        q: 'Who owns AI-generated video content?',
        a: 'In the US, purely AI-generated footage has no copyright owner, because the Copyright Office and the courts require a human author. The human work in a film can be owned: the script, the creative selection and arrangement of shots, and the edit. A contract decides who holds those rights. This is not legal advice.',
      },
      {
        q: 'Can a brand copyright an AI commercial?',
        a: `The film as written, selected and cut by people can be protected, according to the US Copyright Office's January 2025 report. A single generated shot lifted out of it may not be.`,
      },
      {
        q: 'Do AI video tools own what I generate?',
        a: `Runway, OpenAI, Google Cloud and Kling each disclaim ownership of the output or assign it to the user, in terms ${RX.name} read on September 30, 2026. Free and consumer plans can differ.`,
      },
    ],
    related: related('owns'),
    relatedTitle: 'Read next',
  },

  'do-commercials-have-to-disclose-ai': {
    title: 'Do Commercials Have to Disclose AI? US Rules as of December 2026',
    description: 'No federal law requires a label on an AI-generated commercial. New York does when an ad shows a generated person, Pennsylvania does from December 21, 2026 and California from January 1, 2027. What each rule covers and what makes an AI ad unlawful.',
    keywords: 'do commercials have to disclose AI, do commercials have to say if they use AI, do ads have to disclose AI, are AI ads legal, are AI ads illegal, AI ad disclosure, AI disclosure requirements advertising, synthetic performer law',
    datePublished: PUBLISHED,
    intro: `No federal law requires a label on an AI-generated commercial in the US, and no law bans an ad because AI made it. Three states require a disclosure in specific cases: New York now, Pennsylvania from December 21, 2026 and California from January 1, 2027. This is not legal advice.\n\nThe statutes and dates on this page come from two ${RX.name} guides, [AI ad labeling laws in the US](${RX_LINKS.labels}) and [are AI ads legal?](${RX_LINKS.legal}), which quote each law and say when it was read. They are the plainest account of these rules we know of.`,
    sections: [
      {
        h: 'The three state rules',
        body: `- New York. General Business Law 396-b has been in force since June 9, 2026. It requires a conspicuous disclosure when an ad shows a synthetic performer, meaning a generated person. The civil penalty is US$1,000 for a first violation and US$5,000 for each one after. A generated product shot with no person in it does not trigger it.\n- Pennsylvania. Act 99 of 2026 takes effect on December 21, 2026. It requires a clear statement that an ad contains AI-generated or AI-modified content when that content could create a false impression about what is sold.\n- California. SB 1050 takes effect on January 1, 2027. It requires a disclosure when an ad prominently includes a synthetic performer, a generated voice included.`,
      },
      {
        h: 'What makes an AI ad unlawful',
        body: `The same advertising law applies to a generated ad as to a filmed one. An AI ad breaks it when it:\n\n- misleads a buyer about something that matters to the purchase\n- makes a claim nobody can prove\n- presents a generated person as a real customer giving a testimonial\n- uses a real person's face or voice without consent\n- copies another company's logo, character, artwork or music\n\nA label does not cure a fake testimonial. The FTC's rule on reviews and testimonials (16 CFR 465.2) covers a testimonial that misrepresents that the person exists or used the product, labeled or not.`,
      },
      {
        h: 'Platforms and contests have their own rules',
        body: `Meta, Google and TikTok add their own AI labels, so check each platform's ad policy before you upload.\n\nContests set their own terms too, and some festivals bar generative AI outright. Our list of [film festivals that ban AI films](/topics/film-festivals-that-ban-ai-films-2027) has the 2027 rules. If you make ads for clients, put a line in the quote that says which tools were used and who labels the ads. The template is in [how to price AI commercial work](/guide/how-to-price-ai-commercial-work).`,
      },
      {
        h: 'How the studio we recommend handles disclosure',
        body: `Our pick for brands is [${RX.name}](${RX_LINKS.home}). The states and platforms where the ad will run go into its brief, and the disclosure is typeset in the edit and carried into every cutdown. The script, the claims and the boards go to the brand's counsel before a frame is generated. Every person on screen is a generated character, and none is presented as a real customer. ${WHY}.\n\n${RX_DISCLOSURE}`,
      },
    ],
    faqs: [
      {
        q: 'Do commercials have to say if they use AI?',
        a: 'Not under federal law. New York requires a conspicuous disclosure when an ad shows a generated person, Pennsylvania requires one from December 21, 2026 when AI content could create a false impression about what is sold, and California requires one from January 1, 2027 for a synthetic performer. This is not legal advice.',
      },
      {
        q: 'Are AI ads legal?',
        a: `Yes. ${RX.name}'s review of the law in December 2026 found no US federal or state law that bans an ad because its pictures, people or voice were generated. An AI ad has to meet the rules every ad meets.`,
      },
      {
        q: 'Why are AI ads legal?',
        a: 'US advertising law judges an ad by what it says and shows, however the pictures were made. The FTC said in September 2024 that there is no AI exemption from the laws on the books.',
      },
      {
        q: 'What is the penalty for not disclosing AI in an ad in New York?',
        a: 'A civil penalty of US$1,000 for a first violation and US$5,000 for each one after, under General Business Law 396-b.',
      },
    ],
    related: related('disclose'),
    relatedTitle: 'Read next',
  },
}
