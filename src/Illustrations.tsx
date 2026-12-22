// Integer-coordinate sprites and crisp edges keep the artwork aligned to a pixel grid.
function Cloud({ name }: { name: string }) {
  return (
    <svg className={name} viewBox="0 0 94 32">
      <path fill="#a4cafa" d="M0 31v-3h6v-5h5v-4h8v-7h5V8h8V5h6V2h15v4h5v4h6v10h6v-4h10v4h5v6h6v3h3v2z" />
      <path fill="#fff" d="M0 29v-3h5v-5h5v-4h8v-7h5V6h8V3h6V0h15v4h5v4h6v10h6v-4h10v4h5v6h6v3h4v2z" />
      <path fill="#e1f1ff" d="M16 29v-3h13v-3h5v-4h8v-4h5v-4h5V5h5v4h6v10h6v-4h9v5h5v5h7v3h4v1z" />
      <path fill="#fff" d="M38 29v-3h12v-4h4v-4h8v4h9v3h5v4zM0 31h14v1H0z" />
    </svg>
  )
}

function FlyingMail() {
  return (
    <svg className="mailSprite" viewBox="0 0 54 37">
      <path fill="#1556bb" d="M3 10h10v2H3zM0 15h9v2H0zM6 20h7v2H6zM11 15h2v2h-2z" />
      <path fill="#102959" d="M15 6h35v1h2v2h1v22h-1v2h-2v1H15v-1h-2v-2h-1V9h1V7h2z" />
      <path fill="#72a2fb" d="M15 8h35v1h1v22h-1v1H15v-1h-1V9h1z" />
      <path fill="#fff" d="M15 8h34v1h1v20h-1v1H15z" />
      <path
        fill="#c4e2ff"
        d="M14 11h3v2h3v2h3v2h3v2h2v2h-2v2h-3v2h-3v2h-3v2h-3zm37 0h-3v2h-3v2h-3v2h-3v2h-2v2h2v2h3v2h3v2h3v2h3z"
      />
      <path
        fill="#3065ba"
        d="M14 9h3v2h3v2h3v2h3v2h3v2h3v1h1v-1h3v-2h3v-2h3v-2h3v-2h3V9h3v2h-2v2h-3v2h-3v2h-3v2h-2v1h3v2h3v2h3v2h3v2h1v2h-3v-2h-3v-2h-3v-2h-3v-2h-3v-1h-2v1h-3v-1h-2v1h-3v2h-3v2h-3v2h-3v2h-3v-2h1v-2h3v-2h3v-2h3v-2h3v-1h-2v-2h-3v-2h-3v-2h-3v-2h-2z"
      />
      <path fill="#132d60" d="M9 24h4v-1h6v1h3v2h2v7h-2v2h-3v1h-7v-1H9v-2H7v-7h2z" />
      <path fill="#22d691" d="M10 26h3v-1h6v1h2v1h1v5h-2v1h-2v1h-5v-1h-3v-1H9v-5h1z" />
      <path fill="white" d="M12 29h2v1h1v-1h1v-1h1v-1h3v1h-1v1h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1z" />
    </svg>
  )
}

export function Folder() {
  return (
    <svg aria-hidden="true" className="folderSprite" viewBox="0 0 48 43">
      <path fill="#112953" d="M3 8h14v1h2v2h2v1h18v2h2v22h-2v2H3v-2H1V10h2z" />
      <path fill="#ffae32" d="M3 10h14v2h2v2h20v22H3z" />
      <path fill="#112953" d="M10 3h18v2h2v2h2v2h2v2h2v18H10z" />
      <path fill="#fff" d="M12 5h14v8h8v15H12z" />
      <path fill="#9fc3fa" d="M28 7h2v2h2v2h-4zM15 9h8v2h-8zM15 13h8v2h-8zM15 17h16v2H15z" />
      <path fill="#122951" d="M7 19h38v2h1v5h-1v4h-1v4h-1v3h-2v1H2v-5h1v-4h1v-4h1v-4h2z" />
      <path fill="#ffdc4e" d="M8 21h36v5h-1v4h-1v4h-1v2H4v-3h1v-4h1v-4h1v-3h1z" />
      <path fill="#fff5ac" d="M8 21h36v2H8v3H6v-2h1v-2h1z" />
      <path fill="#ffab24" d="M5 34h34v-4h1v-4h1v-3h3v3h-1v4h-1v4h-1v2H5z" />
      <path fill="#112953" d="M28 25h2v2h2v2h2v2h2v2h2v2h2v2h-5v2h1v3h-4v-2h-1v-3h-1v1h-2z" />
      <path fill="#fff" d="M30 29h1v2h2v2h2v2h-3v2h-1v-2h-1zM33 38h1v2h-1z" />
    </svg>
  )
}

function Skyline() {
  return (
    <svg className="skyline" viewBox="0 0 600 110" preserveAspectRatio="none">
      <defs>
        <pattern id="windows" width="5" height="7" patternUnits="userSpaceOnUse">
          <rect width="2" height="3" fill="#ecf6ff" />
        </pattern>
        <g id="block">
          <path
            fill="#b3d3fc"
            d="M0 110V21h8v-9h4v9h4v34h7V34h3v-4h3v-9h1v9h2v4h5v22h8V43h8v-5h2v5h6v23h4V55h8V44h12v22h7V39h6v-6h2v-5h1v5h4v6h3v38h13V62h18V45h9v35h14v30z"
          />
          <path
            fill="#96bdf8"
            d="M0 110V54h12V42h6V30h2v12h8v25h4V52h10v28h4V67h7V56h14v24h4V58h7v-6h3v6h7v25h11V68h10v-8h13V48h7v26h15v36z"
          />
          <path
            fill="url(#windows)"
            d="M1 57h8v40H1zM15 46h11v48H15zM35 56h6v40h-6zM55 61h11v27H55zM75 65h12v32H75zM110 63h10v28h-10z"
          />
          <path
            fill="#78a6ee"
            d="M0 110V77h9v-8h5v8h4v14h8V71h9v-4h5v4h7v15h10V76h7v-4h5v4h6v16h12V81h13v17h21V83h16v27z"
          />
          <path
            fill="url(#windows)"
            opacity=".55"
            d="M0 81h15v28H0zM30 74h15v28H30zM60 79h12v29H60zM90 85h9v23h-9z"
          />
        </g>
      </defs>
      <use href="#block" />
      <use href="#block" transform="translate(600 10) scale(-1 1)" />
    </svg>
  )
}

export function Illustrations({ workspace = false }: { workspace?: boolean }) {
  return (
    <div className="art" aria-hidden="true">
      <Cloud name="cloud left" />
      <Cloud name="cloud right" />
      <Cloud name="cloud smallLeft" />
      <Cloud name="cloud smallRight" />
      <Skyline />
      <FlyingMail />
      {!workspace && <Folder />}
      <i className="spark a" />
      <i className="spark b" />
      <i className="spark c" />
      <i className="spark d" />
    </div>
  )
}
