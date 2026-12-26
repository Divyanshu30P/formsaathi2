export function Logo() {
  return (
    <svg viewBox="0 0 40 40" width="39" height="39" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#087e73" />
      <path d="M11 11q0-2 2-2h15v5H16v5h7v5h-7v7h-5Z" fill="white" />
      <path
        d="m21 27 3 3 7-9"
        fill="none"
        stroke="#a2f6d8"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function IDArt() {
  return (
    <svg viewBox="0 0 166 114" className="idart" aria-hidden="true">
      <circle cx="84" cy="61" r="51" fill="#d0eee5" />
      <g fill="none" stroke="#94cdbf" strokeDasharray="3 4">
        <path d="M0 77q15 21 46-26t76 8q22 29 44-12" />
        <circle cx="84" cy="61" r="47" />
      </g>
      <g transform="rotate(8 83 53)">
        <rect
          x="47"
          y="21"
          width="86"
          height="62"
          rx="8"
          fill="#42ad96"
          stroke="#167e70"
        />
        <rect x="47" y="31" width="86" height="10" fill="#116a61" />
      </g>
      <g transform="rotate(-9 73 58)">
        <rect
          x="27"
          y="34"
          width="94"
          height="64"
          rx="9"
          fill="#107a70"
          opacity=".18"
        />
        <rect
          x="27"
          y="30"
          width="94"
          height="64"
          rx="9"
          fill="#fff"
          stroke="#225a59"
          strokeWidth="1.6"
        />
        <rect x="36" y="42" width="33" height="39" rx="5" fill="#cff1e8" />
        <circle cx="52" cy="54" r="7" fill="#208c7a" />
        <path d="M39 77q0-14 13-14t13 14" fill="#208c7a" />
        <path
          d="M78 49h28M78 59h20M78 69h14"
          stroke="#75b9ab"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
      <g transform="translate(106 63)">
        <path
          d="M0 6 17 0l17 6v11q-1 16-17 22Q2 33 0 17Z"
          fill="#087d71"
          stroke="#155650"
          strokeWidth="1.6"
        />
        <path
          d="m10 18 5 5 10-11"
          stroke="white"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path d="m20 18 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#f3b856" />
      <path
        d="M142 19v10m-5-5h10M19 91h8m-4-4v8"
        stroke="#259887"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function ScanArt() {
  return (
    <svg viewBox="0 0 206 154" className="scanart" aria-hidden="true">
      <path
        fill="#e7f6f0"
        d="M36 91C4 43 64 12 112 15s90 48 61 93-111 28-137-17Z"
      />
      <ellipse cx="103" cy="133" rx="64" ry="5" fill="#d1e9e1" />
      <g fill="none" stroke="#93cbbd" strokeWidth="1.4" strokeDasharray="3 5">
        <ellipse
          cx="101"
          cy="78"
          rx="94"
          ry="35"
          transform="rotate(-18 101 78)"
        />
      </g>
      <g transform="rotate(-9 98 76)">
        <rect
          x="56"
          y="25"
          width="80"
          height="104"
          rx="9"
          fill="#a1e1d0"
          stroke="#268d7c"
          strokeWidth="1.6"
        />
      </g>
      <g transform="rotate(7 108 76)" strokeLinejoin="round">
        <path
          d="M78 21h48l21 21v76a8 8 0 0 1-8 8H78a8 8 0 0 1-8-8V29a8 8 0 0 1 8-8Z"
          fill="white"
          stroke="#245b59"
          strokeWidth="2"
        />
        <path
          d="M126 21v16q0 5 5 5h16Z"
          fill="#b7e6d9"
          stroke="#245b59"
          strokeWidth="2"
        />
        <path
          d="M82 41h25"
          stroke="#23a28f"
          strokeWidth="6"
          strokeLinecap="round"
        />
        {[59, 78, 97].map((y, i) => (
          <g key={y}>
            <rect
              x="82"
              y={y}
              width="10"
              height="10"
              rx="2"
              fill={i === 2 ? "white" : "#ddf7ee"}
              stroke="#3da995"
              strokeWidth="1.5"
            />
            {i < 2 && (
              <path
                d={"M84 " + (y + 4) + "l3 3 6-7"}
                fill="none"
                stroke="#087b70"
                strokeWidth="2"
              />
            )}
            <path
              d={"M100 " + (y + 5) + "h28"}
              stroke="#bfd5d2"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
        ))}
      </g>
      <g transform="translate(141 100) rotate(-8)">
        <path
          d="M13 14 31 32"
          stroke="#185654"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <circle r="24" fill="#6ac7b4" stroke="#185654" strokeWidth="2" />
        <circle r="18" fill="white" stroke="#185654" strokeWidth="1.6" />
        <path
          d="m-9 0 6 6 12-13"
          fill="none"
          stroke="#0a8877"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path d="m37 46 3 10 10 3-10 3-3 10-3-10-10-3 10-3Z" fill="#f1b34d" />
      <path d="m167 28 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#229985" />
      <path
        d="M29 102h10m-5-5v10M71 7h8m-4-4v8"
        stroke="#229985"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
