import { useEffect, useRef } from 'react'
import envelope from './art/pressure-burst.svg?raw'
import folder from './art/csv-folder.svg?raw'

const introKey = 'extractor-iq:burst-seen'
let seen = false
try {
  seen = sessionStorage.getItem(introKey) === '1'
} catch {
  // In a storage-restricted tab the in-memory flag still prevents repeats.
}

// The two self-contained SVGs use local IDs and animation names. Keep their
// styles isolated from each other and from the rest of the page.
const spriteStyles = `<style>
  svg { width:100%; height:100%; display:block }
  :host(:not([data-playing])) svg * { animation:none !important }
  :host([data-paused]) svg * { animation-play-state:paused !important }
</style>`

export function HeroSprite({ kind }: { kind: 'envelope' | 'folder' }) {
  const ref = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const button = ref.current!
    const frame = button.querySelector('span')!
    const root = frame.shadowRoot ?? frame.attachShadow({ mode: 'open' })
    // Only trusted, local, build-time artwork is inserted here.
    root.innerHTML = spriteStyles + (kind === 'envelope' ? envelope : folder)
    const cycle = root.querySelector<SVGGElement>('.bounce')!
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const headline = button.closest('.hero')!.querySelector('h1')!
    let inView = false
    let hovering = false
    let repeat: number | undefined
    let intro = kind === 'envelope' && !seen && !motion.matches

    function stopRepeat() {
      window.clearTimeout(repeat)
      repeat = undefined
    }

    function play() {
      if (!inView || document.hidden || motion.matches || frame.hasAttribute('data-playing')) return
      stopRepeat()
      if (intro) {
        intro = false
        seen = true
        try {
          sessionStorage.setItem(introKey, '1')
        } catch {
          // Session storage is optional.
        }
      }
      frame.setAttribute('data-playing', '')
    }

    function ended(event: AnimationEvent) {
      // Both assets have a master bounce that lasts exactly one full cycle.
      if (event.animationName !== 'bounce') return
      frame.removeAttribute('data-playing')
      if (hovering) repeat = window.setTimeout(play, 500)
    }

    function enter(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || motion.matches) return
      hovering = true
      play()
    }
    function leave() {
      hovering = false
      stopRepeat()
    }

    function sync() {
      const paused = !inView || document.hidden
      frame.toggleAttribute('data-paused', paused)
      button.disabled = motion.matches
      if (motion.matches) {
        intro = false
        leave()
        frame.removeAttribute('data-playing')
      } else if (paused) {
        stopRepeat()
      } else if ((intro && !headline.classList.contains('typing')) || (hovering && repeat === undefined)) {
        play()
      }
    }

    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      sync()
    })
    const typing = new MutationObserver(sync)
    if (intro) typing.observe(headline, { attributes: true, attributeFilter: ['class'] })
    visibility.observe(button)
    button.addEventListener('pointerenter', enter)
    button.addEventListener('pointerleave', leave)
    button.addEventListener('pointercancel', leave)
    button.addEventListener('click', play)
    cycle.addEventListener('animationend', ended)
    document.addEventListener('visibilitychange', sync)
    motion.addEventListener('change', sync)
    sync()
    return () => {
      stopRepeat()
      visibility.disconnect()
      typing.disconnect()
      button.removeEventListener('pointerenter', enter)
      button.removeEventListener('pointerleave', leave)
      button.removeEventListener('pointercancel', leave)
      button.removeEventListener('click', play)
      cycle.removeEventListener('animationend', ended)
      document.removeEventListener('visibilitychange', sync)
      motion.removeEventListener('change', sync)
      frame.removeAttribute('data-playing')
    }
  }, [kind])

  return (
    <button
      type="button"
      className={'heroSprite ' + kind}
      aria-label={kind === 'envelope' ? 'Play email burst animation' : 'Play CSV folder animation'}
      ref={ref}
    >
      <span aria-hidden="true" />
    </button>
  )
}
