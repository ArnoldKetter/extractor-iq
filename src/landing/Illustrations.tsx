// Standalone vector illustrations keep the hero crisp without third-party assets.
export function Illustrations() {
  return (
    <div className="art" aria-hidden="true">
      <svg className="sheet" viewBox="0 0 96 106">
        <defs>
          <linearGradient id="paper" x2=".8" y2="1">
            <stop stopColor="#d6fbea" />
            <stop offset="1" stopColor="#80dfb8" />
          </linearGradient>
          <linearGradient id="grid" x2=".4" y2="1">
            <stop stopColor="#54dca6" />
            <stop offset="1" stopColor="#1bb984" />
          </linearGradient>
        </defs>
        <path
          d="M24 5h33l24 24v59a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10V15A10 10 0 0 1 24 5"
          fill="url(#paper)"
          stroke="#88e3be"
          strokeWidth="1.5"
        />
        <path d="M57 5v16q0 8 8 8h16" fill="#fff" opacity=".92" />
        <rect
          x="4"
          y="37"
          width="58"
          height="49"
          rx="10"
          fill="url(#grid)"
          stroke="#ffffff70"
          strokeWidth="2"
        />
        <path
          d="M17 50h32v23H17zM17 61.5h32M28 50v23"
          fill="none"
          stroke="white"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </svg>
      <svg className="contact" viewBox="0 0 118 90">
        <defs>
          <linearGradient id="lilac" x2=".6" y2="1">
            <stop stopColor="#e9e2ff" />
            <stop offset="1" stopColor="#b3a1ff" />
          </linearGradient>
        </defs>
        <rect
          x="4"
          y="6"
          width="110"
          height="78"
          rx="16"
          fill="url(#lilac)"
          stroke="#c6b9ff"
          strokeWidth="2"
        />
        <circle cx="36" cy="35" r="11" fill="#fff" />
        <path d="M17 64q2-15 19-15t19 15q0 3-4 3H21q-4 0-4-3" fill="white" />
        <path
          d="M67 35h30M67 48h22M67 61h12"
          fill="none"
          stroke="white"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </svg>
      <svg className="plane" viewBox="0 0 197 148">
        <defs>
          <linearGradient id="wings" x1="1" x2="0" y2=".65">
            <stop stopColor="#60b9ff" />
            <stop offset="1" stopColor="#b1dfff" />
          </linearGradient>
        </defs>
        <path
          d="M2 108c61 59 104 18 77 3-21-12-23 30 30 8q15-6 24-23"
          fill="none"
          stroke="#83bdff"
          strokeDasharray="5 7"
          strokeLinecap="round"
          strokeWidth="2"
        />
        <path fill="#398cf1" d="m125 66 63-60-51 89-12-29Z" />
        <path fill="#70abff" d="m137 95 4-27 17 7z" />
        <path fill="url(#wings)" d="M83 44q-4-2 1-4L186 5q4-1 0 3l-61 58z" />
        <path fill="url(#wings)" d="m138 62 49-56q3-3 2 2l-14 86q-1 5-4 2z" />
      </svg>
      <svg className="letter" viewBox="0 0 118 98">
        <defs>
          <linearGradient id="mail" x2=".4" y2="1">
            <stop stopColor="#ffd89f" />
            <stop offset="1" stopColor="#ffa358" />
          </linearGradient>
          <linearGradient id="flap" x2="0" y2="1">
            <stop stopColor="#ffefd4" />
            <stop offset="1" stopColor="#ffd397" />
          </linearGradient>
        </defs>
        <rect x="5" y="16" width="96" height="68" rx="13" fill="url(#mail)" />
        <path d="m7 28 39 32q7 6 14 0l39-32" fill="#ed9343" stroke="#ed9343" strokeWidth="3" />
        <path d="M6 25q2-10 13-10h69q11 0 12 10L60 57q-7 6-14 0z" fill="url(#flap)" />
        <circle cx="93" cy="72" r="21" fill="#4ecf9a" stroke="white" strokeWidth="4" />
        <path
          d="m84 72 6 6 12-13"
          fill="none"
          stroke="white"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <i className="star s1" />
      <i className="star s2" />
      <i className="star s3" />
      <i className="star s4" />
    </div>
  )
}
