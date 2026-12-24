import { typeIn } from '../motion'
import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Files,
  ListFilter,
  Download,
  Menu,
  X,
  ShieldCheck,
  Terminal,
  DatabaseBackup,
  Globe,
  LockKeyhole,
  Columns3,
} from 'lucide-react'
import { Illustrations } from '../Illustrations'
import { HeroSprite } from './HeroSprite'
import { Sample } from './Sample'
import './landing.css'

const sections = [
  ['How It Works', '#how-it-works'],
  ['Features', '#features'],
  ['FAQ', '#faq'],
]
const steps = [
  {
    icon: Files,
    title: 'Add your lists',
    text: 'Drop in one or more CSV or TXT files, or paste addresses. Choose the email column in each CSV.',
  },
  {
    icon: ListFilter,
    title: 'Review the results',
    text: 'See which rows failed the format check and which were duplicates. You decide what to do with flagged addresses.',
  },
  {
    icon: Download,
    title: 'Export one CSV',
    text: 'Download the emails you kept with all your original columns. Export rejected rows separately if you want to fix them.',
  },
]
const features = [
  {
    icon: Columns3,
    title: 'Keep the details',
    text: 'When an address appears twice, Extractor IQ fills blank fields from the later row. The first value wins if both have data.',
  },
  {
    icon: Globe,
    title: 'Check mail routing',
    text: 'Optional DNS checks show whether a domain has a mail route and whether SPF and DMARC records are present.',
  },
  {
    icon: LockKeyhole,
    title: 'Keep control of your data',
    text: 'Your contact lists stay in your browser. Use your own suppression list to flag people or domains to exclude.',
  },
  {
    icon: DatabaseBackup,
    title: 'Pick up where you left off',
    text: 'Save results in this browser, reopen them from History, or download a passphrase-protected backup to move between devices.',
  },
]
const questions = [
  [
    'Is Extractor IQ free?',
    'Yes. Import, review and export your lists for free. You don’t need an account or a credit card.',
  ],
  [
    'Do my email lists leave my device?',
    'The app processes your files locally. If you choose to check domains, Google Public DNS receives those domain names and your network IP. Email addresses and the other columns stay on your device.',
  ],
  [
    'Will it tell me if an inbox exists?',
    'No. Extractor IQ checks email format, flags common risks and can look up mail routing records. Those checks cannot confirm that a particular mailbox exists or guarantee delivery.',
  ],
  [
    'How large can my lists be?',
    'We tested 10 million single-column sample rows in desktop Chromium. Your capacity depends on available memory, browser storage and the number of columns. Try smaller batches for very wide files.',
  ],
  [
    'Can I reopen a previous list?',
    'Choose Save project in Results, then open it from History in the same browser. Local copies are unencrypted. Use a trusted device and download an encrypted backup before clearing site data or switching browsers.',
  ],
]
function Brand() {
  return (
    <a className="brand" href="#top">
      <img alt="" width="40" height="40" src="/extractor-iq.svg" />
      Extractor IQ
    </a>
  )
}
function Navigation() {
  const [active, setActive] = useState(false)
  return (
    <header
      onKeyDown={(e) => {
        if (e.key === 'Escape') setActive(false)
      }}
    >
      <div className="navigation">
        <div className="wordmark">
          <Brand />
          <small>V2.2 Beta</small>
        </div>
        <nav id="nav" className={active ? 'open' : ''}>
          {sections.map(([text, href]) => (
            <a key={href} href={href} onClick={() => setActive(false)}>
              {text}
            </a>
          ))}
        </nav>
        <a className="primary launch" href="/">
          Open App <ArrowUpRight />
        </a>
        <button
          className="menu"
          aria-label={active ? 'Close menu' : 'Open menu'}
          aria-expanded={active}
          aria-controls="nav"
          onClick={() => setActive(!active)}
        >
          {active ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  )
}
function Start() {
  return (
    <a className="primary start" href="/">
      Clean my list for free <ArrowRight />
    </a>
  )
}
export function Landing() {
  const [collapsed, setCollapsed] = useState(false)
  return (
    <div id="top">
      <Navigation />
      <main>
        <div className="showcase">
          <section className="hero">
            <Illustrations />
            <HeroSprite kind="envelope" />
            <HeroSprite kind="folder" />
            <a className="badge" href="https://www.outboundiq.net/">
              <Terminal /> A free tool by OutBound IQ
            </a>
            <h1 ref={typeIn}>
              Turn messy email lists
              <br /> into <span>one clean CSV.</span>
            </h1>
            <p ref={typeIn}>
              Combine lead lists, remove duplicates and catch invalid email formats. Keep every column from
              your original files.
            </p>
            <div className="heroActions">
              <Start />
              <a className="demoLink" href="#demo" onClick={() => setCollapsed(false)}>
                Try the demo <ChevronDown />
              </a>
            </div>
            <div className="privacy">
              <ShieldCheck /> No sign-up needed <b>·</b> Your files stay on your device
            </div>
          </section>
          <Sample collapsed={collapsed} setCollapsed={setCollapsed} />
        </div>
        <section className="section" id="how-it-works">
          <h2 ref={typeIn}>
            How it <span>works</span>
          </h2>
          <div className="steps">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <article key={title}>
                <div className="stepIcon">
                  <Icon />
                  <small>0{i + 1}</small>
                </div>
                <h3 ref={typeIn}>{title}</h3>
                <p ref={typeIn}>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="tint" id="features">
          <div className="section">
            <h2 ref={typeIn}>
              More than <span>deduplication</span>
            </h2>
            <div className="features">
              {features.map(({ icon: Icon, title, text }) => (
                <article key={title}>
                  <div className="featureIcon">
                    <Icon />
                  </div>
                  <div>
                    <h3 ref={typeIn}>{title}</h3>
                    <p ref={typeIn}>{text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section className="section" id="faq">
          <h2 ref={typeIn}>
            Frequently asked <span>questions</span>
          </h2>
          {questions.map(([title, text]) => (
            <details key={title}>
              <summary>
                {title}
                <ChevronDown />
              </summary>
              <p ref={typeIn}>{text}</p>
            </details>
          ))}
        </section>
        <section className="closing tint">
          <h2 ref={typeIn}>
            Ready to <span>clean your list?</span>
          </h2>
          <Start />
        </section>
      </main>
      <footer>
        <Brand />
        <a href="https://www.outboundiq.net/">
          Built by OutBound IQ <ArrowUpRight />
        </a>
      </footer>
    </div>
  )
}
