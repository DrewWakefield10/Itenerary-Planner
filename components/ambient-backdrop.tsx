export default function AmbientBackdrop() {
  return (
    <>
      <div className="ambient" aria-hidden="true">
        <div className="ambient-scroll">
          <CompassRose className="ambient-rose ambient-rose--north" />
          <CompassRose className="ambient-rose ambient-rose--south" />
        </div>
        <span className="ambient-star ambient-star--a">✳</span>
        <span className="ambient-star ambient-star--b">✳</span>
        <span className="ambient-star ambient-star--c">✳</span>
      </div>
      <div className="ambient-foreground" aria-hidden="true">
        <AmbientBoat />
      </div>
    </>
  );
}

function AmbientBoat() {
  return (
    <div className="ambient-boat">
      <svg
        viewBox="0 0 320 120"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <g
          className="ambient-boat-hull"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M40 74c18 11 58 17 118 17 39 0 71-5 96-17l-17-22H57L40 74Z" />
          <path d="M57 52h180" />
          <path d="M148 52V12" />
          <path d="M154 18l70 30h-70z" />
          <path d="M142 22 88 48h54z" />
          <path className="ambient-boat-flag" d="M148 12l22 6-22 7z" />
          <path d="M57 52 24 60M237 52l33 8" />
          <path d="M16 60h20M266 60h20" />
        </g>
        <g
          className="ambient-water"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        >
          <path d="M4 98c18-6 34 6 52 0s34 6 52 0 34 6 52 0 34 6 52 0 34 6 52 0 28 4 40 0" />
          <path
            d="M34 111c16-5 30 5 46 0s30 5 46 0 30 5 46 0 30 5 46 0 30 5 46 0"
            opacity=".55"
          />
        </g>
      </svg>
    </div>
  );
}

function CompassRose({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 420 420"
      fill="none"
      focusable="false"
      aria-hidden="true"
    >
      <g stroke="currentColor" strokeWidth="0.9">
        <circle cx="210" cy="210" r="196" />
        <circle cx="210" cy="210" r="164" strokeDasharray="2 9" />
        <circle cx="210" cy="210" r="108" />
        <circle cx="210" cy="210" r="14" />
        <path d="M210 38l11 145-11 20-11-20z" />
        <path d="M210 382l-11-145 11-20 11 20z" />
        <path d="M382 210l-145 11-20-11 20-11z" />
        <path d="M38 210l145-11 20 11-20 11z" />
        <path d="M210 14v18M210 388v18M14 210h18M388 210h18" strokeDasharray="2 5" />
        <path d="M71 71l13 13M336 336l13 13M71 349l13-13M336 84l13-13" />
        <path d="M86 210h22M312 210h22M210 86v22M210 312v22" />
      </g>
    </svg>
  );
}
