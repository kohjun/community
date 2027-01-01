import type { WitnessSceneData } from "../domain/witness";

// Keep the upper-left sky and upper-right number board free in all four locations.
function Sky({ weather }: Pick<WitnessSceneData, "weather">) {
  const sky = { sun: "#79dfef", cloud: "#86cbe9", rain: "#99b6d5", moon: "#3c528c" };
  return (
    <>
      <path d="M0 0H600V335H0Z" fill={sky[weather]} />
      <g transform="translate(81 64)" strokeWidth="4">
        {weather === "sun" ? (
          <g stroke="#df7318" fill="#ffd437">
            <path
              d="M0-47V-37M0 37V47M-47 0H-37M37 0H47M-33-33L-26-26M26 26L33 33M33-33L26-26M-26 26L-33 33"
              strokeWidth="7"
            />
            <circle r="28" />
            <path d="M-19-5Q-15-17-5-18" fill="none" stroke="#fff6af" strokeWidth="6" />
          </g>
        ) : weather === "moon" ? (
          <g fill="#ffeb8a" stroke="none">
            <path d="M2-39A40 40 0 1 0 36 14Q-16 14 2-39Z" stroke="#152956" />
            <path d="M36-41L40-30L51-26L40-22L36-11L32-22L21-26L32-30ZM-48 16L-44 24L-36 28L-44 32L-48 40L-52 32L-60 28L-52 24Z" />
            <circle cx="-46" cy="-33" r="3" />
            <circle cx="65" cy="13" r="4" />
          </g>
        ) : (
          <g transform={weather === "rain" ? "translate(0 -11)" : undefined}>
            <path
              d="M-35 22C-66 22-66-16-41-16Q-33-34-15-28C1-54 38-37 38-12C62-14 67 22 37 22Z"
              fill={weather === "rain" ? "#63759a" : "#fffefd"}
            />
            {weather === "rain" && (
              <path
                d="M-29 34L-36 49M-3 34L-10 49M23 34L16 49M49 34L42 49"
                stroke="#005fd0"
                strokeWidth="7"
              />
            )}
          </g>
        )}
      </g>
    </>
  );
}

function Storefront() {
  return (
    <g>
      <path fill="#8399bb" d="M0 174H36V146H107V165H161V319H0Z" />
      <path fill="#3a9e81" d="M0 230Q22 189 58 215Q84 170 143 209V304H0Z" />
      <path fill="#fff3da" d="M167 0H600V327H167Z" />
      <path fill="#66b3cc" d="M187 70H571V291H187Z" />
      <path fill="#aeecf3" d="M194 80H336V282H194Z" />
      <path fill="#ffffff80" d="M197 198L284 87H322L197 246ZM210 267L314 135V163L233 267Z" />
      <path fill="#27405f" d="M446 90H569V279H446Z" />
      {[0, 1].map((row) => (
        <g key={row} transform={`translate(456 ${152 + row * 70})`}>
          {["#f68a63", "#f6c95b", "#63cfac", "#f68a63"].map((tint, i) => (
            <g key={i} transform={`translate(${i * 26} 0)`}>
              <path d="M0 23V2Q0-4 6-6V-16H15V-6Q20-4 20 2V23Z" fill={tint} />
              <path d="M4 5H16V13H4Z" fill="#ffefd4" stroke="none" />
            </g>
          ))}
          <path fill="#c0eff9" d="M-12 24H117V38H-12Z" />
        </g>
      ))}
      <path fill="#21766f" d="M158 0H600V38H158Z" />
      <path fill="#ffd573" d="M158 22H600V36H158Z" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <path
          key={i}
          transform={`translate(${139 + i * 47} 0)`}
          fill={i % 2 ? "#fff6e1" : "#ff7055"}
          d="M19 36H66L47 78V80C47 108 0 108 0 80V78Z"
        />
      ))}
      <path fill="#87cfd5" d="M0 277H600V460H0Z" />
      <path d="M0 318H600M0 386H600M300 277V460M180 277L100 460M420 277L500 460" stroke="#59b3c1" />
      <path d="M140 258H600V284H140Z" fill="#ffd071" />
    </g>
  );
}

function Beach() {
  return (
    <>
      <path
        fill="#61b1b8"
        d="M0 197Q52 192 92 167Q143 134 185 165Q235 194 319 186Q366 149 421 181Q454 201 600 165V240H0Z"
      />
      <path fill="#169ec4" d="M0 193H600V350H0Z" />
      <path fill="#36ced2" d="M0 230Q60 245 114 227T225 231T345 221T465 232T600 214V320H0Z" />
      <path fill="#ffe0a7" d="M0 240Q68 243 155 268Q264 297 386 251T600 277V460H0Z" />
      <path
        fill="none"
        stroke="#f9ffff"
        strokeWidth="10"
        d="M0 242Q68 245 155 270Q264 299 386 253T600 279"
      />
      <path
        stroke="#b8f5f4"
        strokeWidth="5"
        d="M12 205H43M167 219H199M23 222H50M466 216H488M551 234H578"
      />
      <g transform="translate(108 192)">
        <path d="M0-58V0" />
        <path d="M-41-7L-4-55V-7Z" fill="#fff3d9" />
        <path d="M5-42L32-7H5Z" fill="#fa6e53" />
        <path d="M-50 0H45L29 18H-34Z" fill="#f7834e" />
      </g>
      <path d="M505 280H545Q584 179 498 75L479 83Q547 171 505 280Z" fill="#d98449" />
      <path d="M519 237L551 242M529 201L549 203M526 165L550 160" fill="none" />
      <path
        fill="#209e7a"
        d="M495 80Q559 24 608 103Q571 86 549 96Q583 101 584 158Q547 122 504 114Q476 133 467 161Q447 113 470 91Q407 86 356 101Q386 28 495 80Z"
      />
      <path
        fill="#58c984"
        d="M493 71Q480-10 393-4Q438 10 445 37Q395 6 338 45Q419 46 452 68Q479 96 493 71Z"
      />
      <path
        fill="#e8ad6e"
        stroke="none"
        d="M15 334H58L65 343H20ZM189 438H245L226 430H200ZM468 313H533L504 306H485ZM352 377L402 376L383 368Z"
      />
    </>
  );
}

function Park() {
  return (
    <>
      <path d="M0 166L30 166V139H100V160H155V120H195V212H0Z" fill="#639bb2" />
      <path
        d="M0 209Q20 156 65 186Q116 146 156 178L231 156Q285 195 329 186Q349 124 424 178Q475 140 519 182Q541 148 600 185V300H0Z"
        fill="#219977"
      />
      <path d="M0 231H600V460H0Z" fill="#86d579" />
      <path fill="#ffe4ab" d="M329 231Q263 314 147 460H468Q326 367 397 231Z" />
      <g fill="#fff5d6">
        <path d="M381 212H600V229H381Z" />
        {[410, 460, 510, 560].map((x) => (
          <path key={x} transform={`translate(${x} 0)`} d="M0 199L12 186L24 199V261L0 263Z" />
        ))}
      </g>
      <path
        d="M453 263Q496 218 469 129L425 89L436 66L496 97L528 41L551 63L518 145Q497 202 537 265Z"
        fill="#ba6a45"
      />
      <path
        d="M478 112C451 145 363 105 405 57Q363 23 421-10H602V137Q565 151 537 126Q513 167 478 112Z"
        fill="#32ad6b"
      />
      <path
        d="M401 54Q426 66 453 46Q481 59 502 24Q542 47 581 36L614 54V-10H418Q383 10 401 54Z"
        fill="#84db73"
      />
      <g transform="translate(26 0)">
        <path d="M25 213V303M149 213V303" strokeWidth="12" />
        <path d="M9 203H166V239H9ZM0 250H175V268H0Z" fill="#fda46c" />
        <path d="M15 221H159" stroke="#c87650" />
      </g>
      <path
        fill="none"
        stroke="#42ac6e"
        strokeWidth="5"
        d="M14 293L22 304L27 294M164 336L176 350L188 338M44 421L52 431L59 421M570 314L584 328L593 316M404 389L417 398L429 388"
      />
    </>
  );
}

function Station() {
  return (
    <>
      <path fill="#77a6c0" d="M0 160H25V121H83V154H129V112H190V90H253V260H0Z" />
      <path d="M45 133V149M63 133V149M144 132H179M144 147H179" stroke="#bdedf2" strokeWidth="6" />
      <path d="M0 223V196Q5 145 97 143H602V251H16Z" fill="#f6fbfb" />
      <path
        d="M4 203Q8 167 77 166L63 203ZM104 166H200V204H104ZM383 165H441V204H383ZM467 165H563V204H467Z"
        fill="#397897"
      />
      <path
        d="M141 166L112 202H142L171 166ZM510 166L481 202H511L540 166Z"
        fill="#e3feff6e"
        stroke="none"
      />
      <path d="M4 212H601V231H14Z" fill="#f76c44" />
      <circle cx="38" cy="221" r="10" fill="#ffdd62" />
      <path d="M0 252H600V460H0Z" fill="#acc6db" />
      <path d="M0 348H600M0 425H600M300 252V460M180 252L85 460M420 252L515 460" stroke="#8daec9" />
      <path d="M0 259H600V282H0Z" fill="#ffce51" />
      <path d="M0 270H600" strokeDasharray="6 12" stroke="#d49b30" strokeWidth="7" />
      <path d="M549 14H578V307H549Z" fill="#567492" />
      <path d="M184 0H604V42H176L149 28Z" fill="#29597a" />
      <path d="M188 0H604V15H193L149 28Z" fill="#f96e64" />
      <path d="M201 42H450V57H201Z" fill="#fff5ac" />
    </>
  );
}

export function LocationArt({
  theme,
  weather,
  number,
}: Pick<WitnessSceneData, "theme" | "weather" | "number">) {
  const Place = { store: Storefront, beach: Beach, park: Park, station: Station }[theme];
  return (
    <>
      <g stroke="#28526d" strokeWidth="3">
        <Sky weather={weather} />
        <Place />
      </g>
      <g transform="translate(463 20)">
        <rect x="2" y="5" width="116" height="72" rx="14" fill="#1b3859" />
        <rect width="116" height="72" rx="14" fill="#fff9da" />
        <circle cx="10" cy="36" r="3" fill="#526882" stroke="none" />
        <circle cx="106" cy="36" r="3" fill="#526882" stroke="none" />
        <text
          x="58"
          y="55"
          fill="#122e52"
          stroke="none"
          fontFamily="Arial,sans-serif"
          fontSize="56"
          fontWeight="900"
          textAnchor="middle"
        >
          {number}
        </text>
      </g>
    </>
  );
}
