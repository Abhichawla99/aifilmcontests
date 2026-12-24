import { craftGuideOgImage, craftGuideOgImageSize } from '@/lib/craftGuideOgImage'
import { CRAFT_GUIDES } from '@/data/craft-guides'

export const alt = 'AI Film Contests'
export const size = craftGuideOgImageSize
export const contentType = 'image/png'
export const revalidate = 900

export default function Image() {
  return craftGuideOgImage(CRAFT_GUIDES['ai-commercial-storyboard-and-shot-list'])
}
