import { glow, text, underline } from 'holdin/extras'
import { Hold } from 'holdin/react'

export function reactHoldJsx() {
  const ok1 = (
    <Hold feedback={underline} from="right" offset={4}>
      <button />
    </Hold>
  )
  const ok2 = (
    <Hold feedback={text} from="pointer">
      <button />
    </Hold>
  )
  const ok3 = (
    <Hold feedback={glow} done="flash">
      <button />
    </Hold>
  )
  const bad1 = (
    // @ts-expect-error -- glow has no direction
    <Hold feedback={glow} from="top">
      <button />
    </Hold>
  )
  const bad2 = (
    // @ts-expect-error -- underline runs left or right only
    <Hold feedback={underline} from="top">
      <button />
    </Hold>
  )
  const bad3 = (
    // @ts-expect-error -- glow does not declare offset support
    <Hold feedback={glow} offset={6}>
      <button />
    </Hold>
  )
  return [ok1, ok2, ok3, bad1, bad2, bad3]
}
