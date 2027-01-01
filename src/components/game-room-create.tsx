"use client";

import { SnapPangSettingsFields } from "./snap-pang-settings-fields";
import { DEFAULT_SNAP_PANG_SETTINGS, type SnapPangSettings } from "@/domain/snap-pang";
import { ClocktowerSettingsFields } from "./clocktower-settings-fields";
import { DEFAULT_CLOCKTOWER_SETTINGS, type ClocktowerSettings } from "@/domain/clocktower-game";
import { SECRET_MAX, SECRET_MIN } from "@/domain/secret-mission";
import { DEFAULT_FOLEY_FILM, FOLEY_MAX, FOLEY_MIN, type FoleyFilmId } from "@/domain/foley";
import { FoleyFilmPicker } from "./foley-film-picker";
import { MafiaSettingsFields } from "./mafia-settings-fields";
import {
  DEFAULT_MAFIA_SETTINGS,
  MAFIA_MAX_PLAYERS,
  MAFIA_MIN_PLAYERS,
  type MafiaSettings,
} from "@/domain/mafia-game";
import {
  CreativeSettingsFields,
  DEFAULT_CREATIVE_OPTIONS,
  type CreativeOptions,
} from "./creative-settings-fields";
import type { GameRoomSettings } from "@/domain/game-room";
import { DRAWING_MODES } from "@/domain/creative-games";
import { DEFAULT_TEMPERATURE_SETTINGS } from "@/domain/temperature-game";
import { TemperatureSettingsFields } from "./temperature-settings-fields";
import { ToastSettingsFields } from "./toast-settings-fields";
import { AuctionSettingsFields } from "./auction-settings-fields";
import type { ToastMode } from "@/domain/toast-game";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Gamepad2,
  Link2,
  Search,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { useSession } from "./session-provider";
import { appRequest } from "@/lib/api-client";
import { trackEvent } from "@/lib/analytics-client";
import {
  WORD_CATEGORIES,
  WORD_MODE_LABELS,
  type WordCategory,
  type WordMode,
} from "@/domain/word-liar";
import styles from "./game-room.module.css";
import { GameTutorial } from "./game-tutorial";
import { GameCover } from "./game-cover";
import {
  GAME_CATALOG,
  GAME_GENRES,
  type CatalogGameId,
  type GameFilters,
  type GameCatalogLocation,
  readGameCatalog,
  writeGameFilters,
} from "@/domain/game-catalog";
import catalog from "./game-catalog.module.css";
import { useSavedGames } from "@/lib/saved-games";
import { useGameAudio } from "@/lib/useGameAudio";
const ROOM_NOTES: Partial<Record<CatalogGameId, string>> = {
  "snap-pang": "카메라 영상은 기기 안에서만 분석하고 서버로 보내거나 저장하지 않아요.",
  drawing: "그림은 참가자끼리만 공유해요. 결과와 개인 자료는 종료 후 24시간 동안 볼 수 있어요.",
  clue: "현재 위치를 수집하지 않아요. 개인 사진은 참가자만 볼 수 있어요.",
  temperature: "상황과 제출 결과는 참가자와 진행자가 확인할 수 있어요.",
  toast: "물이나 음료로도 건배할 수 있어요.",
  "mbti-intro": "입력한 MBTI는 게임이 끝나면 참가자에게 공개돼요.",
  auction:
    "게임 머니는 현금으로 교환할 수 없어요. 판매자 잔액은 음수가 될 수 있고 유찰 시 매입금을 돌려받아요.",
  "secret-mission": "미션에 적힌 말이나 행동을 그대로 부탁하면 안 돼요.",
  foley:
    "마이크 사용을 허용한 뒤 직접 만든 소리만 녹음하세요. 제출한 소리는 이 방에서만 들을 수 있고 게임 시작 후 최대 30분간 보관해요.",
};

function minimumFor(game: CatalogGameId, drawingMode: CreativeOptions["drawingMode"]) {
  switch (game) {
    case "mafia":
      return MAFIA_MIN_PLAYERS;
    case "drawing":
      return DRAWING_MODES[drawingMode].minimum;
    case "secret-mission":
      return SECRET_MIN;
    case "foley":
      return FOLEY_MIN;
    case "clue":
    case "lobby":
    case "snap-pang":
    case "racing":
    case "ice-brawl":
    case "witness":
    case "clocktower":
      return 2;
    default:
      return 3;
  }
}

export function GameRoomCreate({
  initial = readGameCatalog(new URLSearchParams()),
}: {
  initial?: GameCatalogLocation;
}) {
  const initialGame = initial.game ?? "mbti-intro";
  const initialMinimum = minimumFor(initialGame, DEFAULT_CREATIVE_OPTIONS.drawingMode);
  const { session, ready } = useSession(),
    router = useRouter();
  const [title, setTitle] = useState(
      () => GAME_CATALOG.find((game) => game.id === initialGame)!.roomTitle,
    ),
    [capacity, setCapacity] = useState(8),
    [minPlayers, setMinPlayers] = useState<number>(initialMinimum);
  const [gameType, setGameType] = useState<CatalogGameId>(initialGame),
    [foleyFilm, setFoleyFilm] = useState<FoleyFilmId>(DEFAULT_FOLEY_FILM),
    [showSetup, setShowSetup] = useState(Boolean(initial.game)),
    [filters, setFilters] = useState<GameFilters>({
      query: initial.query,
      genre: initial.genre,
      savedOnly: initial.savedOnly,
    }),
    [maxRounds, setMaxRounds] = useState(5);
  const { query, genre, savedOnly } = filters;
  function updateFilters(changes: Partial<GameFilters>) {
    const next = { ...filters, ...changes };
    const url = new URL(window.location.href);
    writeGameFilters(url.searchParams, next);
    window.history.replaceState(null, "", url);
    setFilters(next);
  }
  function gameUrl(id: CatalogGameId) {
    const params = new URLSearchParams({ game: id });
    if (fromTown) params.set("from", "town");
    writeGameFilters(params, filters);
    return "/games?" + params;
  }
  const setupHeading = useRef<HTMLHeadingElement>(null),
    catalogHeading = useRef<HTMLHeadingElement>(null),
    settingsHeading = useRef<HTMLHeadingElement>(null);
  const gameCardLink = useRef<HTMLAnchorElement | null>(null);
  const activeGenre = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const button = activeGenre.current;
    const group = button?.parentElement;
    if (showSetup || !button || !group || group.scrollWidth <= group.clientWidth) return;
    const item = button.getBoundingClientRect();
    const bounds = group.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right) {
      group.scrollLeft += item.left - bounds.left - (group.clientWidth - item.width) / 2;
    }
  }, [genre, showSetup]);
  const selected = GAME_CATALOG.find((game) => game.id === gameType)!;
  useGameAudio(showSetup ? gameType : null, { role: "solo", scope: "context" });
  const [savedGames, toggleSavedGame] = useSavedGames();
  const games = GAME_CATALOG.filter(
    (game) =>
      (genre === "전체" || game.genre === genre) &&
      (!savedOnly || savedGames.includes(game.id)) &&
      [game.title, game.summary, game.genre, ...game.tags]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  function reveal(target: { current: HTMLElement | null }) {
    requestAnimationFrame(() => {
      target.current?.focus({ preventScroll: true });
      target.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
    });
  }
  function chooseGame(id: CatalogGameId) {
    const next = GAME_CATALOG.find((game) => game.id === id)!;
    setGameType(id);
    if (id === "mafia") {
      setCapacity((v) => Math.min(MAFIA_MAX_PLAYERS, Math.max(MAFIA_MIN_PLAYERS, v)));
      setMinPlayers(MAFIA_MIN_PLAYERS);
    } else if (id === "secret-mission") {
      setCapacity(8);
      setMinPlayers(SECRET_MIN);
    } else if (id === "foley") {
      setCapacity(8);
      setMinPlayers(FOLEY_MIN);
    } else if (id === "clocktower" || id === "witness") {
      setCapacity((v) => Math.min(30, Math.max(2, v)));
      setMinPlayers(2);
    } else if (
      id === "drawing" ||
      id === "clue" ||
      id === "snap-pang" ||
      id === "racing" ||
      id === "ice-brawl"
    ) {
      const min = id === "drawing" ? DRAWING_MODES[creative.drawingMode].minimum : 2;
      setCapacity((v) => Math.min(12, Math.max(min, v)));
      setMinPlayers(min);
    } else if (id !== "lobby") {
      setCapacity((value) => Math.max(3, value));
      setMinPlayers((value) => Math.max(3, value));
    }
    setAuctionRounds((rounds) => Math.max(rounds, capacity + 1));
    setTitle(next.roomTitle);
    setError("");
    setShowSetup(true);
    reveal(setupHeading);
  }
  function openGame(event: MouseEvent<HTMLAnchorElement>, id: CatalogGameId) {
    if (busy) {
      event.preventDefault();
      return;
    }
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    gameCardLink.current = event.currentTarget;
    const url = new URL(window.location.href);
    url.searchParams.set("game", id);
    url.hash = "";
    window.history.pushState({ sliperGameCatalog: true }, "", url);
    trackEvent("web_game_selected", { gameType: id });
    chooseGame(id);
  }
  function showCatalog() {
    setShowSetup(false);
    reveal(gameCardLink.current?.isConnected ? gameCardLink : catalogHeading);
  }
  function returnToCatalog() {
    if (window.history.state?.sliperGameCatalog === true) {
      window.history.back();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("game");
    window.history.pushState(null, "", url);
    showCatalog();
  }
  const [snapPang, setSnapPang] = useState<SnapPangSettings>(DEFAULT_SNAP_PANG_SETTINGS);
  const [clocktower, setClocktower] = useState<ClocktowerSettings>(DEFAULT_CLOCKTOWER_SETTINGS);
  const [mafia, setMafia] = useState<MafiaSettings>(DEFAULT_MAFIA_SETTINGS);
  const [temperature, setTemperature] = useState(DEFAULT_TEMPERATURE_SETTINGS);
  const [creative, setCreative] = useState<
    Pick<GameRoomSettings, keyof typeof DEFAULT_CREATIVE_OPTIONS>
  >({ ...DEFAULT_CREATIVE_OPTIONS });
  const minimum = minimumFor(gameType, creative.drawingMode);
  const maximum =
    gameType === "mafia"
      ? MAFIA_MAX_PLAYERS
      : gameType === "drawing" ||
          gameType === "clue" ||
          gameType === "snap-pang" ||
          gameType === "racing" ||
          gameType === "ice-brawl"
        ? 12
        : gameType === "secret-mission"
          ? SECRET_MAX
          : gameType === "foley"
            ? FOLEY_MAX
            : 30;
  const changeCreative = (next: Partial<CreativeOptions>) => {
    const { capacity: cap, minPlayers: min, ...fields } = next;
    if (cap !== undefined) setCapacity(cap);
    if (min !== undefined) setMinPlayers(min);
    setCreative((s) => ({ ...s, ...fields }));
  };
  const [toastMode, setToastMode] = useState<ToastMode>("basic"),
    [toastRounds, setToastRounds] = useState(2),
    [toastAnswerSeconds, setToastAnswerSeconds] = useState(30);
  const [auctionRounds, setAuctionRounds] = useState(12),
    [auctionInitialMoney, setAuctionInitialMoney] = useState(1000),
    [auctionBidSeconds, setAuctionBidSeconds] = useState(60);
  const [wordCategory, setWordCategory] = useState<WordCategory>("food"),
    [wordMode, setWordMode] = useState<WordMode>("classic");
  const [fromTown, setFromTown] = useState(initial.fromTown);
  const readCatalogLocation = useEffectEvent((initial: boolean) => {
    if (window.location.pathname !== "/games") return;
    const { query, genre, savedOnly, fromTown, game } = readGameCatalog(
      new URLSearchParams(window.location.search),
    );
    setFromTown(fromTown);
    setFilters({ query, genre, savedOnly });
    if (!game) {
      if (showSetup) showCatalog();
      return;
    }
    if (initial) trackEvent("web_game_selected", { gameType: game });
    if (game !== gameType) {
      chooseGame(game);
    } else if (!showSetup) {
      setShowSetup(true);
      reveal(setupHeading);
    }
  });
  useEffect(() => {
    readCatalogLocation(true);
    const onHistoryChange = () => readCatalogLocation(false);
    window.addEventListener("popstate", onHistoryChange);
    return () => window.removeEventListener("popstate", onHistoryChange);
  }, []);
  const [recent, setRecent] = useState<{ id: string; title: string; phase: string }[]>([]);
  useEffect(() => {
    if (!ready || !session?.authenticated || session.restricted) {
      setRecent([]);
      return;
    }
    const controller = new AbortController();
    void appRequest<typeof recent>("/api/games", "GET", undefined, controller.signal)
      .then(setRecent)
      .catch(() => {});
    return () => controller.abort();
  }, [ready, session?.authenticated, session?.restricted]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const room = await appRequest<{ id: string }>("/api/games", "POST", {
        gameType,
        ...(gameType === "foley" ? { foleyFilm } : {}),
        ...creative,
        ...(gameType === "clocktower"
          ? {
              clocktowerWinRule: clocktower.winRule,
              clocktowerPickCount: clocktower.pickCount,
              clocktowerCourseStyle: clocktower.courseStyle,
              clocktowerInputMode: clocktower.inputMode,
              clocktowerCustomEntries: clocktower.customEntries,
            }
          : {}),
        ...(gameType === "snap-pang"
          ? {
              snapPreset: snapPang.preset,
              snapRounds: snapPang.rounds,
              snapSeconds: snapPang.seconds,
            }
          : {}),
        ...(gameType === "mafia"
          ? {
              mafiaNightSeconds: mafia.nightSeconds,
              mafiaDaySeconds: mafia.daySeconds,
              mafiaVoteSeconds: mafia.voteSeconds,
              mafiaIncludeJester: mafia.includeJester,
              mafiaRevealRoleOnDeath: mafia.revealRoleOnDeath,
            }
          : {}),
        ...(gameType === "temperature"
          ? {
              temperatureMode: temperature.mode,
              temperatureRounds: temperature.rounds,
              temperatureAnswerSeconds: temperature.answerSeconds,
            }
          : {}),
        toastMode,
        toastRounds,
        toastAnswerSeconds,
        auctionRounds,
        auctionInitialMoney,
        auctionBidSeconds,
        maxRounds,
        wordCategory,
        wordMode,
        title,
        capacity,
        minPlayers,
      });
      trackEvent("web_game_room_created", { gameType, fromTown });
      router.push(`/games/${room.id}?host=1${fromTown ? "&from=town" : ""}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "방을 만들지 못했어요.");
      setBusy(false);
    }
  }
  return (
    <div className={styles.screen}>
      <section
        aria-labelledby="game-catalog-heading"
        className={catalog.library}
        hidden={showSetup}
      >
        <header className={catalog.catalogHeader}>
          <h1 id="game-catalog-heading" ref={catalogHeading} tabIndex={-1}>
            <Gamepad2 size={17} aria-hidden="true" /> 웹게임{" "}
            <small className="ui-number" aria-live="polite">
              {games.length}개
            </small>
          </h1>
          {recent.length > 0 && (
            <a href="#my-game-rooms" className={catalog.myRooms}>
              내 게임방 <ArrowRight size={15} aria-hidden="true" />
            </a>
          )}
          <search className={catalog.search}>
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              aria-label="게임 검색"
              name="gameQuery"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="게임 이름이나 장르 검색"
              value={query}
              onChange={(event) => updateFilters({ query: event.target.value })}
            />
          </search>
        </header>
        <div className={catalog.filters}>
          <div className={catalog.facts}>
            {[
              { icon: Link2, label: "QR 초대" },
              { icon: UsersRound, label: "가입 없이 참가" },
              { icon: Check, label: "설치 없이 실행" },
            ].map(({ icon: Icon, label }) => (
              <span key={label}>
                <Icon size={14} aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>
          <button
            type="button"
            className={catalog.savedFilter}
            aria-pressed={savedOnly}
            onClick={() => updateFilters({ savedOnly: !savedOnly })}
          >
            <Bookmark size={14} fill={savedOnly ? "currentColor" : "none"} aria-hidden="true" />
            찜한 게임
          </button>
          <div className="ui-segments" role="group" aria-label="게임 장르">
            {GAME_GENRES.map((item) => (
              <button
                type="button"
                key={item}
                ref={genre === item ? activeGenre : undefined}
                aria-pressed={genre === item}
                onClick={() => updateFilters({ genre: item })}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <div className={catalog.gameGrid}>
          {games.map((game, index) => (
            <article key={game.id} className={catalog.gameCard}>
              <GameCover game={game.id} eager={!showSetup && index === 0} />
              <div className={catalog.cardBody}>
                <h2>
                  <a
                    href={gameUrl(game.id)}
                    className={catalog.cardAction}
                    aria-disabled={busy || undefined}
                    aria-label={`${game.title} 선택`}
                    aria-controls="game-setup"
                    onClick={(event) => openGame(event, game.id)}
                  >
                    {game.title}
                  </a>
                </h2>
                <p>{game.summary}</p>
                <footer className={catalog.cardBottom}>
                  <UsersRound size={14} aria-hidden="true" /> {game.players.split(", ")[0]}{" "}
                  <ArrowRight size={14} aria-hidden="true" />
                </footer>
              </div>
              <button
                type="button"
                className={catalog.save}
                aria-label={game.title + " 찜하기"}
                aria-pressed={savedGames.includes(game.id)}
                onClick={() => toggleSavedGame(game.id)}
              >
                <Bookmark
                  size={18}
                  fill={savedGames.includes(game.id) ? "currentColor" : "none"}
                  aria-hidden="true"
                />
              </button>
            </article>
          ))}
        </div>
        {games.length === 0 && (
          <div className={catalog.empty} role="status">
            <Search size={25} aria-hidden="true" />
            <h2>{savedOnly && !savedGames.length ? "찜한 게임이 없어요" : "검색 결과가 없어요"}</h2>
            <button
              type="button"
              onClick={() => updateFilters({ query: "", genre: "전체", savedOnly: false })}
            >
              전체 게임 보기
            </button>
          </div>
        )}
      </section>
      {showSetup && (
        <section id="game-setup" className={catalog.setup} aria-labelledby="game-setup-heading">
          <button type="button" className={catalog.back} onClick={returnToCatalog}>
            <ArrowLeft size={16} aria-hidden="true" /> 다른 게임 고르기
          </button>
          <div className={catalog.detailGrid}>
            <div className={catalog.detail}>
              <GameCover game={gameType} large />
              <div className={catalog.detailBody}>
                <h1 id="game-setup-heading" ref={setupHeading} tabIndex={-1}>
                  {selected.title}
                </h1>
                {gameType !== "lobby" && <p className={catalog.hook}>{selected.summary}</p>}
                <div className={catalog.detailFacts}>
                  <span>
                    <UsersRound size={15} aria-hidden="true" /> {selected.players}
                  </span>
                  {gameType !== "lobby" && <span>{selected.format}</span>}
                </div>
                {gameType === "clocktower" && (
                  <Link href="/games/clocktower" className={styles.secondary}>
                    로그인 없이 휴대폰 한 대로 추첨하기 <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
                <ul className={catalog.highlights}>
                  {selected.highlights.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
                <div className={catalog.detailActions}>
                  <button
                    type="button"
                    className={catalog.openSettings}
                    aria-controls="game-settings-heading"
                    onClick={() => reveal(settingsHeading)}
                  >
                    방 설정으로 이동 <ArrowRight size={16} aria-hidden="true" />
                  </button>
                  <GameTutorial
                    game={gameType}
                    wordMode={wordMode}
                    variant={
                      gameType === "drawing"
                        ? creative.drawingMode
                        : gameType === "clue"
                          ? creative.clueMode
                          : gameType === "temperature"
                            ? temperature.mode
                            : gameType === "toast"
                              ? toastMode
                              : undefined
                    }
                    audience="host"
                  />
                </div>
              </div>
            </div>
            <section
              className={`${styles.card} ${catalog.settings}`}
              aria-labelledby="game-settings-heading"
              aria-label={`${selected.title} 방 설정`}
            >
              <div className={styles.sectionTitle}>
                <h2
                  id="game-settings-heading"
                  ref={settingsHeading}
                  tabIndex={-1}
                  className={catalog.settingsHeading}
                >
                  게임방 열기
                </h2>
              </div>
              <form
                onSubmit={submit}
                method="post"
                aria-labelledby="game-settings-heading"
                className={styles.form}
              >
                {gameType === "foley" && (
                  <FoleyFilmPicker value={foleyFilm} onChange={setFoleyFilm} disabled={busy} />
                )}
                {gameType === "clocktower" && (
                  <ClocktowerSettingsFields
                    value={clocktower}
                    disabled={busy}
                    onChange={(next) => setClocktower((prev) => ({ ...prev, ...next }))}
                  />
                )}
                {gameType === "snap-pang" && (
                  <SnapPangSettingsFields
                    value={snapPang}
                    disabled={busy}
                    onChange={(next) => setSnapPang((prev) => ({ ...prev, ...next }))}
                  />
                )}
                {(gameType === "drawing" || gameType === "clue") && (
                  <CreativeSettingsFields
                    kind={gameType}
                    value={{ ...creative, capacity, minPlayers }}
                    disabled={busy}
                    onChange={changeCreative}
                  />
                )}
                {gameType === "temperature" && (
                  <TemperatureSettingsFields
                    value={temperature}
                    capacity={capacity}
                    disabled={busy}
                    rowClassName={styles.fields}
                    onChange={setTemperature}
                  />
                )}
                {gameType === "toast" && (
                  <ToastSettingsFields
                    value={{
                      mode: toastMode,
                      rounds: toastRounds,
                      answerSeconds: toastAnswerSeconds,
                    }}
                    capacity={capacity}
                    disabled={busy}
                    rowClassName={styles.fields}
                    roundsLabel="건배 라운드 수"
                    secondsLabel="건배 선택 제한시간"
                    onChange={(next) => {
                      if (next.mode) setToastMode(next.mode);
                      if (next.rounds !== undefined) setToastRounds(next.rounds);
                      if (next.answerSeconds !== undefined)
                        setToastAnswerSeconds(next.answerSeconds);
                    }}
                  />
                )}
                {gameType === "mafia" && (
                  <MafiaSettingsFields
                    value={mafia}
                    capacity={capacity}
                    disabled={busy}
                    onChange={(next) => setMafia((current) => ({ ...current, ...next }))}
                  />
                )}
                {gameType === "auction" && (
                  <AuctionSettingsFields
                    value={{
                      rounds: auctionRounds,
                      initialMoney: auctionInitialMoney,
                      bidSeconds: auctionBidSeconds,
                    }}
                    capacity={capacity}
                    minRounds={capacity + 1}
                    disabled={busy}
                    rowClassName={styles.fields}
                    labels={{
                      rounds: "총 경매 라운드",
                      money: "시작 게임 머니",
                      seconds: "물건당 입찰 시간",
                    }}
                    onChange={(next) => {
                      if (next.rounds !== undefined) setAuctionRounds(next.rounds);
                      if (next.initialMoney !== undefined)
                        setAuctionInitialMoney(next.initialMoney);
                      if (next.bidSeconds !== undefined) setAuctionBidSeconds(next.bidSeconds);
                    }}
                  />
                )}
                {gameType === "word-liar" && (
                  <>
                    <label>
                      제시어 카테고리
                      <select
                        aria-label="제시어 카테고리"
                        value={wordCategory}
                        onChange={(e) => setWordCategory(e.target.value as WordCategory)}
                      >
                        {WORD_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      라이어 방식
                      <select
                        aria-label="라이어 방식"
                        value={wordMode}
                        onChange={(e) => setWordMode(e.target.value as WordMode)}
                      >
                        {Object.entries(WORD_MODE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <small className={styles.muted}>
                      {wordMode === "classic"
                        ? "라이어는 제시어 없이 자신의 정체만 알아요. 다른 사람들의 설명을 듣고 자연스럽게 섞여보세요."
                        : "라이어도 같은 카테고리의 다른 제시어를 받아요. 정체를 알려줄지는 모드에 따라 달라요."}
                    </small>
                  </>
                )}
                {gameType === "mbti-intro" && (
                  <>
                    <label>
                      진행 라운드 수
                      <select
                        aria-label="진행 라운드 수"
                        value={maxRounds}
                        onChange={(e) => setMaxRounds(Number(e.target.value))}
                      >
                        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                          <option value={n} key={n}>
                            {n}라운드
                          </option>
                        ))}
                      </select>
                    </label>
                    <small className={styles.muted}>
                      전원을 먼저 맞히면 즉시 종료해요. 마지막 라운드가 끝나면 정답자가 없어도
                      모두의 MBTI를 공개해요.
                    </small>
                  </>
                )}
                <label>
                  방 이름
                  <input
                    maxLength={60}
                    minLength={2}
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="방 이름 입력"
                  />
                </label>
                <div className={styles.fields}>
                  <label>
                    참가 정원
                    <select
                      aria-label="참가 정원"
                      value={capacity}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setCapacity(value);
                        setAuctionRounds((rounds) => Math.max(rounds, value + 1));
                        if (minPlayers > value) setMinPlayers(value);
                      }}
                    >
                      {Array.from({ length: maximum - minimum + 1 }, (_, i) => i + minimum).map(
                        (n) => (
                          <option key={n} value={n}>
                            {n}명
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    시작 최소 인원
                    <select
                      aria-label="시작 최소 인원"
                      value={minPlayers}
                      onChange={(e) => setMinPlayers(Number(e.target.value))}
                    >
                      {Array.from({ length: capacity - minimum + 1 }, (_, i) => i + minimum).map(
                        (n) => (
                          <option key={n} value={n}>
                            {n}명부터
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                </div>
                <p className={styles.muted}>
                  <UsersRound size={14} aria-hidden="true" /> 방장도 참가하면 정원에 포함돼요.
                  <br /> <Check size={14} aria-hidden="true" /> 입장한 참가자 모두 준비하면 시작할
                  수 있어요.
                </p>
                {error && (
                  <p role="alert" className={styles.error}>
                    {error}
                  </p>
                )}
                {!ready ? (
                  <button className={styles.primary} disabled>
                    로그인 확인 중…
                  </button>
                ) : session?.authenticated && !session.restricted ? (
                  <button className={styles.primary} disabled={busy}>
                    {busy ? "방을 여는 중…" : "게임방 만들기"}{" "}
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                ) : (
                  <Link
                    className={styles.primary}
                    href={`/login?returnTo=${encodeURIComponent(gameUrl(gameType))}`}
                  >
                    로그인하고 방 만들기 <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                )}
                <small className={styles.muted}>
                  <Link2 size={14} aria-hidden="true" /> 참가자는 가입 없이 링크나 QR 코드로
                  입장해요. 방은 24시간 동안 유지돼요.
                </small>
              </form>
            </section>
          </div>
          <p className={styles.templateNote}>
            <ShieldCheck size={15} aria-hidden="true" /> 같은 브라우저의 여러 탭은 한 참가자로
            연결돼요.
            {ROOM_NOTES[gameType] && " " + ROOM_NOTES[gameType]}
          </p>
        </section>
      )}
      {recent.length > 0 && (
        <section id="my-game-rooms" className={styles.card} style={{ marginTop: 32 }}>
          <div className={styles.sectionTitle}>
            <h2>내가 연 게임방</h2>
            <small>최근 24시간</small>
          </div>
          <div className={styles.recent}>
            {recent.map((item) => (
              <Link key={item.id} href={`/games/${item.id}?host=1`}>
                <span>{item.title}</span>
                <small>
                  {item.phase === "lobby"
                    ? "준비 중"
                    : item.phase === "playing"
                      ? "진행 중"
                      : item.phase === "finished"
                        ? "라운드 종료"
                        : "종료"}
                </small>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
