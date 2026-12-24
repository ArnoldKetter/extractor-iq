import { typeIn } from './motion'
import { Pause, Play, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import type { Request, Task } from './protocol'

export function Job({
  task,
  send,
  cancel,
}: {
  task: Task
  send: (data: Request) => void
  cancel: () => void
}) {
  const [paused, setPaused] = useState(false)
  const seconds = task.seconds
  return (
    <div className="job">
      <div className="row">
        <div>
          <b>
            {paused ? 'Paused' : task.stage} · {Math.floor(task.fraction * 100)}%
          </b>
          {seconds > 0 && !paused && (
            <span> · About {seconds > 90 ? Math.ceil(seconds / 60) + ' min' : seconds + ' sec'} left</span>
          )}
        </div>
        <div className="actions">
          <button
            onClick={() => {
              send({ action: paused ? 'resume' : 'pause' })
              setPaused(!paused)
            }}
          >
            {paused ? <Play /> : <Pause />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button onClick={cancel}>
            <X />
            Cancel
          </button>
        </div>
      </div>
      <progress max={1} value={task.fraction} />
    </div>
  )
}

export function RulesPanel({ rules, save }: { rules: string; save: (text: string) => void }) {
  const [draft, setDraft] = useState(rules)
  const [error, setError] = useState('')
  return (
    <details className="rules">
      <summary>
        <ShieldCheck />
        Suppression list &amp; blocked domains <small>{rules ? 'Active' : 'Optional'}</small>
      </summary>
      <p ref={typeIn}>
        Paste addresses and exact domain names, or load a single-column TXT or CSV. Matches are flagged for
        review. You can exclude them when exporting without changing your results.
      </p>
      <textarea
        aria-label="Suppression list"
        value={draft}
        placeholder={'someone@example.com\nexample.org'}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="row">
        <input
          aria-label="Load suppression file"
          type="file"
          accept=".txt,.csv"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              if (f.size > 10_000_000) throw new Error()
              const value = await f.text()
              setDraft((prev) => (prev + '\n' + value).trim())
              setError('')
            } catch {
              setError('Choose a readable suppression file up to 10 MB.')
            }
          }}
        />
        <button disabled={draft === rules} onClick={() => save(draft)}>
          Apply rules
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <p>
        Applying rules rebuilds the batch and resets manual removals and DNS results. Clear all also clears
        these rules.
      </p>
    </details>
  )
}
