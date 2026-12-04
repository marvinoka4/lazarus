/**
 * Decorative hero visual: a faded paper hospital folder that comes back to
 * life with a teal glow. Inline SVG and CSS only. The animation rules live in
 * globals.css and are switched off for people who prefer reduced motion.
 */
export default function RevivalFolder() {
  return (
    <div className="revival relative mx-auto aspect-square w-full max-w-[320px]">
      <div className="revival-glow absolute inset-[6%] rounded-full" />
      <svg
        viewBox="0 0 320 320"
        role="img"
        aria-label="A faded paper hospital folder that glows teal as it comes back to life"
        className="relative h-full w-full"
      >
        <defs>
          <linearGradient id="paper-faded" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#E9E4D6" />
            <stop offset="1" stopColor="#D5CFBE" />
          </linearGradient>
          <linearGradient id="paper-alive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#E6FDFF" />
            <stop offset="1" stopColor="#B3F8FE" />
          </linearGradient>
        </defs>

        {/* Faded paper folder */}
        <g>
          <path
            d="M40 92a14 14 0 0 1 14-14h66l18 20h108a14 14 0 0 1 14 14v138a14 14 0 0 1-14 14H54a14 14 0 0 1-14-14z"
            fill="url(#paper-faded)"
            stroke="#B9B2A0"
            strokeWidth="2"
          />
          <path
            d="M76 150h112M76 172h88"
            stroke="#B9B2A0"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="14 6 22 4"
          />
          {/* Coffee ring and a folded corner, for the worn look */}
          <circle
            cx="226"
            cy="214"
            r="22"
            fill="none"
            stroke="#C4B896"
            strokeOpacity="0.6"
            strokeWidth="3"
          />
          <path d="M262 98l0 26-26 0z" fill="#CFC8B4" />
        </g>

        {/* Revived folder fades in over the faded one */}
        <g className="revival-alive">
          <path
            d="M40 92a14 14 0 0 1 14-14h66l18 20h108a14 14 0 0 1 14 14v138a14 14 0 0 1-14 14H54a14 14 0 0 1-14-14z"
            fill="url(#paper-alive)"
            stroke="#02A2B1"
            strokeWidth="2.5"
          />
          <path
            d="M76 150h112M76 172h88"
            stroke="#01747E"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* Health cross */}
          <g transform="translate(206 196)">
            <rect x="-6" y="-18" width="12" height="36" rx="3" fill="#02D1E4" />
            <rect x="-18" y="-6" width="36" height="12" rx="3" fill="#02D1E4" />
          </g>
          <path d="M262 98l0 26-26 0z" fill="#02A2B1" fillOpacity="0.5" />
        </g>
      </svg>
    </div>
  );
}
