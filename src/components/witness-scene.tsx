import type { WitnessSceneData } from "../domain/witness";
import { LocationArt } from "./witness-art";

const colors = { red: "#f63835", blue: "#2370ed", yellow: "#ffd317", green: "#15af4f" };
const ink = "#202640";
const skin = "#ffbf88";
const milk = "#fffbed";

function HeldItem({ held }: Pick<WitnessSceneData, "held">) {
  switch (held) {
    case "phone":
      return (
        <g transform="rotate(12 416 226)">
          <rect x="385" y="139" width="59" height="97" rx="11" fill="#343851" />
          <rect x="393" y="150" width="43" height="69" rx="4" stroke="none" fill="#92ebff" />
          <path
            fill="#e3faff"
            stroke="none"
            d="M393 183L422 150H432L393 197ZM398 202L436 158V165L398 209Z"
          />
          <path d="M408 145H421" stroke="#eef8ff" strokeWidth="3" />
          <circle cx="415" cy="227" r="4" fill="white" stroke="none" />
        </g>
      );
    case "drink":
      return (
        <g transform="rotate(7 417 223)">
          <path d="M418 170V136L442 125" fill="none" strokeWidth="14" />
          <path d="M418 170V136L442 125" fill="none" stroke="#ff5d6a" strokeWidth="6" />
          <path d="M382 160H451L440 243H393Z" fill="#f85977" />
          <path
            d="M396 176L401 236M415 179L416 237M436 179L431 235"
            strokeWidth="10"
            stroke={milk}
          />
          <path d="M379 164L385 151H450L456 164V174H379Z" fill={milk} />
        </g>
      );
    case "book":
      return (
        <g transform="rotate(5 423 226)">
          <path fill="#973f92" d="M369 163L422 169L478 163V233L421 244L369 233Z" />
          <path
            fill={milk}
            d="M377 151Q407 145 423 162Q444 143 470 151V224Q443 218 423 235Q407 221 377 224Z"
          />
          <path d="M423 162V235" />
          <path
            d="M388 170L412 175M388 187L412 192M388 204L412 209M434 175L458 170M434 192L458 187M434 209L458 204"
            strokeWidth="4"
            stroke="#59658a"
          />
        </g>
      );
    case "umbrella":
      return (
        <g transform="rotate(9 415 227)">
          <path d="M415 90V241Q415 259 431 259Q446 259 446 241" fill="none" strokeWidth="9" />
          <path
            d="M337 161C338 86 486 70 495 161Q475 145 456 161Q435 145 416 161Q393 145 375 161Q357 145 337 161Z"
            fill="#fa60a8"
          />
          <path
            d="M375 161Q379 104 415 98Q455 105 456 161Q436 145 416 161Q393 145 375 161Z"
            fill="#ffd8e7"
          />
        </g>
      );
  }
}

function Witness({ hat, shirt, held }: Pick<WitnessSceneData, "hat" | "shirt" | "held">) {
  return (
    <g strokeWidth="5">
      <ellipse cx="296" cy="413" rx="112" ry="14" fill="#21366030" stroke="none" />
      <path fill={skin} d="M243 328H289L275 394H232ZM306 336H352L364 394H320Z" />
      <path fill={milk} d="M236 363L280 368L275 394H232ZM315 368L358 364L364 394H320Z" />
      <path d="M237 377L278 381M317 381L360 378" fill="none" stroke="#609ac4" />
      <path fill={ink} d="M244 300H350L366 352H308L295 333L289 352H228Z" />
      <path d="M266 329L273 312M324 314L334 331" stroke="#4b5273" fill="none" />
      <path
        d="M232 387Q255 396 275 386L278 408Q279 417 269 417H207Q197 399 232 387ZM320 387Q342 395 363 386Q397 397 388 417H329Q317 417 318 407Z"
        fill="#fcfafa"
      />
      <path d="M213 405H272M323 406H383" stroke="#8196af" />
      <path d="M239 391L231 398M354 391L364 398" />

      <path
        fill={skin}
        d="M234 254Q212 272 210 300C193 329 232 339 235 315L241 301Q247 293 254 285ZM351 252Q376 255 400 224Q423 212 427 242Q403 292 362 289Z"
      />
      <path d="M224 314L226 306" fill="none" strokeWidth="3" />
      <path
        fill={colors[shirt]}
        d="M275 217Q244 216 218 254L245 275L253 265L240 315Q294 328 354 315L343 265L361 282L382 242Q351 218 325 218Z"
      />
      <path fill="#20264022" stroke="none" d="M256 270L272 305L351 307L352 314Q294 325 243 314Z" />
      <path d="M316 268H339V286L328 293L316 287Z" fill="none" strokeWidth="3" />
      <path fill={skin} d="M276 210V226Q296 253 321 226V210Z" />
      <path
        d="M257 224Q297 284 337 224M233 243L256 263M351 263L369 238"
        fill="none"
        stroke={milk}
        strokeWidth="5"
      />

      <g transform="rotate(-5 294 157)">
        <path fill={ink} d="M218 175Q191 81 299 80Q389 77 369 171L353 215Q293 234 237 207Z" />
        <path
          fill={skin}
          d="M236 159C204 135 196 186 231 190Q241 221 296 222Q351 222 358 189C392 182 376 139 357 158L350 114H235Z"
        />
        <path
          fill="#40334b"
          d="M220 153Q212 91 288 85Q374 77 369 157L356 168L348 136Q330 147 306 133L311 145Q280 144 264 123Q253 148 237 150L231 172Z"
        />
        <path fill="none" d="M247 153Q254 147 267 150M313 151Q324 146 334 154" strokeWidth="4" />
        {[259, 325].map((x) => (
          <g key={x} stroke="none">
            <ellipse cx={x} cy="168" rx="7" ry="10" fill={ink} />
            <circle cx={x + 2} cy="165" r="2.5" fill="white" />
            <ellipse cx={x < 300 ? 247 : 338} cy="184" rx="12" ry="7" fill="#f98977" />
          </g>
        ))}
        <path d="M293 171L288 177L295 178" fill="none" stroke="#d56b51" strokeWidth="3" />
        <path d="M280 189Q292 194 308 188Q295 213 280 189Z" fill="#ee715e" strokeWidth="4" />
        <circle cx="298" cy="61" r="8" fill={colors[hat]} />
        <path fill={colors[hat]} d="M218 119C223 38 365 41 368 132Q299 114 218 119Z" />
        <path fill="#20264022" stroke="none" d="M313 65Q356 92 325 122L364 129Q362 82 313 65Z" />
        <path d="M244 95Q257 78 279 77" stroke="#ffffff88" strokeWidth="7" fill="none" />
        <path
          fill={colors[hat]}
          d="M365 130Q350 122 329 123Q219 149 188 123C178 108 226 103 267 106Q323 107 365 130Z"
        />
      </g>
      <HeldItem held={held} />
      <path
        d="M397 228Q402 214 417 220L426 224C439 230 429 243 421 249Q414 255 400 247"
        fill={skin}
      />
      <path d="M414 231L428 236" strokeWidth="3" />
    </g>
  );
}

function Animal({ animal }: Pick<WitnessSceneData, "animal">) {
  const chick = animal === "chick";
  const fur = { dog: "#ec9d59", cat: "#ff9e3b", rabbit: milk, chick: "#ffdb29" }[animal];
  return (
    <g fill={fur}>
      <ellipse cx="1" cy="3" rx="75" ry="11" fill="#21366030" stroke="none" />
      {animal === "cat" && <path d="M16-25C64-9 52-74 76-57Q91-47 65-21Q48-4 19-6Z" />}
      {chick ? (
        <>
          <path d="M-16-16V0H-28M16-16V0H28" strokeWidth="7" stroke="#b4601d" fill="none" />
          <path d="M-23-90Q-43-131-9-106Q2-141 12-105Q41-128 29-88Z" />
          <path d="M-41-57Q-89-44-56-24L-32-28ZM41-57Q89-44 56-24L32-28Z" />
          <ellipse cy="-57" rx="53" ry="49" />
          <path d="M-16-50L0-59L16-50L0-37Z" fill="#ff8723" />
        </>
      ) : (
        <>
          <path d="M-38-10Q-50-54 0-60Q46-56 39-10Q1 5-38-10Z" />
          <path d="M-4-63Q-34-43-15-10H14Q38-45-4-63Z" fill="#fff5dc" stroke="none" />
          <path d="M-45 0Q-48-24-28-20Q-14-18-16 0ZM16 0Q12-22 28-20Q48-22 45 0Z" />
          {animal === "rabbit" && (
            <>
              <path d="M-33-94C-80-156-16-189-11-100M11-100C21-187 83-154 34-94" />
              <path d="M-37-133L-24-100M38-133L24-100" stroke="#ff9eac" strokeWidth="11" />
            </>
          )}
          {animal === "cat" ? (
            <>
              <path d="M-50-101Q-54-132-29-111L-16-103Q2-109 16-103L29-112Q54-132 50-101L48-84C74-11-75-11-49-84Z" />
              <path d="M0-103V-91M-17-99L-14-92M17-99L14-92" stroke="#a14c30" strokeWidth="6" />
              <path d="M-40-60L-67-67M-40-53L-67-49M39-60L66-67M39-53L66-49" />
            </>
          ) : (
            <ellipse cy="-73" rx="52" ry="38" />
          )}
          {animal === "dog" && (
            <>
              <path
                d="M-36-100C-55-122-84-52-58-53Q-33-51-36-100ZM36-100C55-122 84-52 58-53Q33-51 36-100Z"
                fill="#8a4e3e"
              />
              <path d="M-10-57Q-12-23 2-23Q16-25 11-57Z" fill="#ff8094" />
            </>
          )}
          <ellipse cy="-56" rx="24" ry="16" fill="#fff3dc" stroke="none" />
          <path d="M-8-65H8Q6-52 0-56Q-6-52-8-65Z" fill={ink} />
          <path d="M-14-53Q-7-47 0-56Q9-47 14-53" fill="none" />
        </>
      )}
      {[-1, 1].map((s) => (
        <g key={s} stroke="none">
          <ellipse cx={s * 22} cy={chick ? -67 : -74} rx="5.5" ry="7" fill={ink} />
          <circle cx={s * 22 + 2} cy={chick ? -69 : -76} r="2" fill="white" />
          <ellipse cx={s * 32} cy={chick ? -53 : -63} rx="7" ry="4" fill="#fb8b7b" />
        </g>
      ))}
    </g>
  );
}

function Detail({ theme }: Pick<WitnessSceneData, "theme">) {
  switch (theme) {
    case "store":
      return (
        <g fill={milk}>
          <path d="M-21 31V-10L-11-29H13L21-10V31Z" />
          <path d="M-21-10H6L13-29L21-10V31H6V-10ZM-12-31H13V-25H-12Z" fill="#58b6f7" />
          <path d="M-8-4C-40 31 20 31-8-4Z" fill="#2187cf" stroke="none" />
        </g>
      );
    case "beach":
      return (
        <g>
          <circle r="25" fill="#fff8e4" />
          <path
            d="M-22-12Q-18-31 8-24Q-11-14-5-4Q-9 5-22-12ZM-6-4Q5 14 21 13Q12 27-5 24Q2 15-6-4Z"
            fill="#fc4f45"
            stroke="none"
          />
          <path
            d="M-6-4Q10-22 16-18Q26-8 24 2Q10-8-6-4ZM-22 11Q-13 12-6-4Q-5 15-16 18Z"
            fill="#2698ea"
            stroke="none"
          />
          <circle cx="-6" cy="-4" r="6" fill={milk} strokeWidth="2" />
        </g>
      );
    case "park":
      return (
        <g fill="#24b35b">
          <path d="M0 0V31Q21 33 22 14Q3 12 0 31Q0 15-21 14Q-21 32 0 31" />
          <path
            fill="#ff6685"
            d="M-10-23C-8-38 8-38 10-23C26-24 28-7 18-4C24 14 9 16 0 8C-10 16-25 12-18-4C-29-8-26-24-10-23Z"
          />
          <circle cy="-11" r="9" fill="#ffe452" />
        </g>
      );
    case "station":
      return (
        <g>
          <path d="M-8-12V-31H9V-12M-13 20V30M13 20V30" fill="none" strokeWidth="6" />
          <rect x="-21" y="-18" width="42" height="43" rx="7" fill="#f37139" />
          <path d="M-11-9V16M0-9V16M11-9V16" stroke="#a23c32" />
        </g>
      );
  }
}

export function WitnessScene({
  scene,
  label,
}: {
  scene: WitnessSceneData;
  label?: string | undefined;
}) {
  const left = scene.side === "left";
  const bottom = Math.min(scene.count, scene.count === 4 ? 2 : 3);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 600 460"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={label ?? "관찰 장면"}
      stroke={ink}
      strokeWidth="4"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    >
      <LocationArt {...scene} />
      <Witness {...scene} />
      <g transform={`translate(${left ? 102 : 498} 405)`}>
        <Animal animal={scene.animal} />
      </g>
      <g transform={`translate(${left ? 498 : 102} 380)`} strokeWidth="3.5">
        {Array.from({ length: scene.count }, (_, i) => {
          const first = i < bottom;
          const column = first ? i : i - bottom;
          const columns = first ? bottom : scene.count - bottom;
          return (
            <g
              key={i}
              transform={`translate(${(column - (columns - 1) / 2) * 61} ${first ? 0 : -75})`}
            >
              <ellipse cy="31" rx="27" ry="6" fill="#21366038" stroke="none" />
              <Detail theme={scene.theme} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}
