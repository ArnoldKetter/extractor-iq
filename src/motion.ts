const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// A highlight only affects paint. Screen readers, text selection and line breaks
// see the entire message from the first frame, even across spans and <br>s.
const supported = 'highlights' in CSS && 'Highlight' in window && 'Segmenter' in Intl
const pending = supported ? new Highlight() : null
const cursor = pending && new Highlight()
if (pending && cursor) {
  CSS.highlights.set('untyped', pending)
  CSS.highlights.set('caret', cursor)
}

function typeText(element: HTMLElement) {
  if (!pending || !cursor || reduced.matches) return
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const letters: { node: Node; index: number; end: number }[] = []
  const segmenter = new Intl.Segmenter()
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const { index, segment } of segmenter.segment(node.textContent ?? '')) {
      letters.push({ node, index, end: index + segment.length })
    }
  }
  if (!letters.length) return

  const rest = new Range()
  rest.selectNodeContents(element)
  pending.add(rest)
  const block = new Range()
  const heading = element.matches('h1, h2')
  if (heading) cursor.add(block)
  element.classList.add('typing')
  const duration = Math.min(letters.length * (heading ? 27 : 12), heading ? 830 : 640)
  const start = performance.now() + (element.matches('h1 + p') ? 220 : 0)
  let frame = 0

  function finish() {
    cancelAnimationFrame(frame)
    pending?.delete(rest)
    cursor?.delete(block)
    element.classList.remove('typing')
  }

  function tick(now: number) {
    const index = Math.floor(Math.max(0, now - start) / duration * letters.length)
    const letter = letters[index]
    if (reduced.matches || !letter || !element.contains(letter.node) ||
        letter.end > (letter.node.textContent?.length ?? 0)) return finish()
    rest.setStart(letter.node, heading ? letter.end : letter.index)
    if (heading) {
      block.setStart(letter.node, letter.index)
      block.setEnd(letter.node, letter.end)
    }
    frame = requestAnimationFrame(tick)
  }
  tick(performance.now())
  return finish
}

// React ref callback. Replay disclosures each time they open, but only type
// page sections once, even if the user scrolls back and forth.
export function typeIn(element: HTMLElement | null) {
  if (!element || !pending) return
  const panel = element.closest('details, dialog')
  if (panel) {
    let stop: ReturnType<typeof typeText>
    const sync = () => {
      stop?.()
      if (panel.hasAttribute('open')) stop = typeText(element)
    }
    const observer = new MutationObserver(sync)
    observer.observe(panel, { attributes: true, attributeFilter: ['open'] })
    sync()
    return () => {
      observer.disconnect()
      stop?.()
    }
  }

  if (element.closest('.section, .closing')) {
    let stop: ReturnType<typeof typeText>
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      stop = typeText(element)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      stop?.()
    }
  }
  return typeText(element)
}

// Click covers touch and keyboard activation as well as the mouse. Use a
// one-shot animation so even a very short press has a visible rebound.
function bounce(event: MouseEvent) {
  if (reduced.matches || !(event.target instanceof Element)) return
  if (event.target.closest('button:disabled')) return
  const control = event.target.closest('button, a[href], summary') ??
    event.target.closest('.icon, .stepIcon, .featureIcon, .fileIcon, .brand img, svg:not(.spin)')
  if (!control) return
  control.animate(
    [2, 0, -3, -4, -2, 0, 1, 0].map(y => ({ translate: `0 ${y}px`, easing: 'step-end' })),
    { duration: 180 },
  )
}

document.addEventListener('click', bounce, true)
if (import.meta.hot) {
  import.meta.hot.dispose(() => document.removeEventListener('click', bounce, true))
}
