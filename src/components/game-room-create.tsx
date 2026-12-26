"use client";

import { GameMark } from "./party-game-marks";
import { SnapPangSettingsFields } from "./snap-pang-settings-fields";
import { DEFAULT_SNAP_PANG_SETTINGS, type SnapPangSettings } from "@/domain/snap-pang";
import { ClocktowerSettingsFields } from "./clocktower-settings-fields";
import { DEFAULT_CLOCKTOWER_SETTINGS, type ClocktowerSettings } from "@/domain/clocktower-game";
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
  UsersRound,
  ShieldCheck,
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
  type GameGenre,
} from "@/domain/game-catalog";
import catalog from "./game-catalog.module.css";
import { useSavedGames } from "@/lib/saved-games";
import { useGameAudio } from "@/lib/useGameAudio";
export function GameRoomCreate() {
  const { session, ready } = useSession(),
    router = useRouter();
  const [title, setTitle] = useState("MBTI 자기소개 게임"),
    [capacity, setCapacity] = useState(8),
    [minPlayers, setMinPlayers] = useState(3);
  const [gameType, setGameType] = useState<CatalogGameId>("mbti-intro"),
    [showSetup, setShowSetup] = useState(false),
    [query, setQuery] = useState(""),
    [genre, setGenre] = useState<GameGenre>("전체"),
    [savedOnly, setSavedOnly] = useState(false),
    [maxRounds, setMaxRounds] = useState(5);
  const setupHeading = useRef<HTMLHeadingElement>(null),
    catalogHeading = useRef<HTMLHeadingElement>(null),
    settingsHeading = useRef<HTMLHeadingElement>(null);
  const gameCardLink = useRef<HTMLAnchorElement | null>(null);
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
    } else if (id === "clocktower") {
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
  const minimum =
    gameType === "mafia"
      ? MAFIA_MIN_PLAYERS
      : gameType === "drawing"
        ? DRAWING_MODES[creative.drawingMode].minimum
        : gameType === "clue" ||
            gameType === "lobby" ||
            gameType === "snap-pang" ||
            gameType === "racing" ||
            gameType === "ice-brawl" ||
            gameType === "clocktower"
          ? 2
          : 3;
  const maximum =
    gameType === "mafia"
      ? MAFIA_MAX_PLAYERS
      : gameType === "drawing" ||
          gameType === "clue" ||
          gameType === "snap-pang" ||
          gameType === "racing" ||
          gameType === "ice-brawl"
        ? 12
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
  const [fromTown, setFromTown] = useState(false);
  const readCatalogLocation = useEffectEvent((initial: boolean) => {
    if (window.location.pathname !== "/games") return;
    const query = new URLSearchParams(window.location.search);
    setFromTown(query.get("from") === "town");
    const game = GAME_CATALOG.find(({ id }) => id === query.get("game"));
    if (!game) {
      if (showSetup) showCatalog();
      return;
    }
    if (initial) trackEvent("web_game_selected", { gameType: game.id });
    if (initial || game.id !== gameType) {
      chooseGame(game.id);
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
    <div className={showSetup ? styles.screen : styles.screen + " " + styles.catalogScreen}>
      <header className={catalog.hero} hidden={showSetup}>
        <div>
          <span className={styles.eyebrow}>
            <Gamepad2 size={17} /> SLIPER PLAY
          </span>
          <h1>오늘은 어떤 게임을 할까요?</h1>
          <p>마음에 드는 게임을 골라요. 각자의 휴대폰이 우리만의 게임판이 돼요.</p>
          <div className={catalog.heroFacts}>
            <span>
              <Link2 size={14} /> 링크·QR로 초대
            </span>
            <span>
              <UsersRound size={14} /> 참가자 가입 없이
            </span>
            <span>
              <Check size={14} /> 설치 없이 플레이
            </span>
          </div>
        </div>
        {recent.length > 0 && (
          <a href="#my-game-rooms" className={catalog.myRooms}>
            내 게임방 <ArrowRight size={15} />
          </a>
        )}
      </header>
      <section
        aria-labelledby="game-catalog-heading"
        className={catalog.library}
        hidden={showSetup}
      >
        <div className={catalog.catalogHeader}>
          <h2 id="game-catalog-heading" ref={catalogHeading} tabIndex={-1}>
            함께할 게임 찾기 <small>{GAME_CATALOG.length}</small>
          </h2>
          <search className={catalog.search}>
            <Search size={17} />
            <input
              type="search"
              aria-label="게임 검색"
              name="gameQuery"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="게임 이름, 취향으로 검색"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </search>
        </div>
        <div className={catalog.filters} role="group" aria-label="게임 장르">
          {GAME_GENRES.map((item) => (
            <button
              type="button"
              key={item}
              aria-pressed={genre === item}
              onClick={() => setGenre(item)}
            >
              {item}
            </button>
          ))}
          <button
            type="button"
            className={catalog.savedFilter}
            aria-pressed={savedOnly}
            onClick={() => setSavedOnly((value) => !value)}
          >
            <Bookmark size={14} fill={savedOnly ? "currentColor" : "none"} aria-hidden="true" />
            찜한 게임 {savedGames.length > 0 && <small>{savedGames.length}</small>}
          </button>
        </div>
        <div className={catalog.gameGrid}>
          {games.map((game, index) => (
            <article key={game.id} className={`${catalog.gameItem} ${catalog.gameCard}`}>
              <GameCover game={game.id} eager={!showSetup && index === 0} />
              <div className={catalog.cardBody}>
                <span className={catalog.genre}>{game.genre}</span>
                <h3>
                  <a
                    href={`/games?game=${game.id}${fromTown ? "&from=town" : ""}`}
                    className={catalog.cardAction}
                    aria-disabled={busy || undefined}
                    aria-label={`${game.title} 선택`}
                    aria-controls="game-setup"
                    onClick={(event) => openGame(event, game.id)}
                  >
                    {game.title}
                  </a>
                </h3>
                <p>{game.summary}</p>
                <div className={catalog.tags}>
                  {game.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
                <footer className={catalog.cardBottom}>
                  <span>
                    <UsersRound size={14} aria-hidden="true" /> {game.players}
                  </span>
                  <span aria-hidden="true">
                    자세히 보기 <ArrowRight size={14} />
                  </span>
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
            <Search size={25} />
            <h3>
              {savedOnly && !savedGames.length
                ? "아직 찜한 게임이 없어요"
                : "맞는 게임을 찾지 못했어요"}
            </h3>
            <p>
              {savedOnly && !savedGames.length
                ? "게임 카드의 북마크를 눌러 찜해두세요."
                : "다른 검색어나 장르로 찾아보세요."}
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setGenre("전체");
                setSavedOnly(false);
              }}
            >
              전체 게임 보기
            </button>
          </div>
        )}
        <p className={catalog.catalogNote}>게임 카드를 누르면 소개와 방 만들기 설정이 열려요.</p>
      </section>
      {showSetup && (
        <section id="game-setup" className={catalog.setup} aria-labelledby="game-setup-heading">
          <button type="button" className={catalog.back} onClick={returnToCatalog}>
            <ArrowLeft size={16} /> 다른 게임 고르기
          </button>
          <div className={catalog.detailGrid}>
            <div className={catalog.detail}>
              <GameCover game={gameType} large />
              <div className={catalog.detailBody}>
                <span className={catalog.detailEyebrow}>{selected.eyebrow}</span>
                <h1 id="game-setup-heading" ref={setupHeading} tabIndex={-1}>
                  {selected.title}
                </h1>
                <p className={catalog.hook}>{selected.hook}</p>
                <div className={catalog.detailFacts}>
                  <span>
                    <UsersRound size={15} /> {selected.players}
                  </span>
                  <span>{selected.format}</span>
                  <span>호스트 참가 가능</span>
                </div>
                {gameType === "clocktower" && (
                  <Link
                    href="/games/clocktower"
                    className={styles.primary}
                    style={{ marginBottom: 14, display: "inline-flex", width: "100%" }}
                  >
                    <GameMark name="pulse" size={16} /> 로그인 없이 1폰으로 바로 돌리기
                    <ArrowRight size={16} />
                  </Link>
                )}
                <button
                  type="button"
                  className={catalog.openSettings}
                  onClick={() => reveal(settingsHeading)}
                >
                  이 게임으로 방 만들기 <ArrowRight size={16} />
                </button>
                <h3>이렇게 플레이해요</h3>
                <ol className={catalog.highlights}>
                  {selected.highlights.map((text, index) => (
                    <li key={text}>
                      <span>{index + 1}</span>
                      <p>{text}</p>
                    </li>
                  ))}
                </ol>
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
                <span className={styles.pill}>진행자 전용</span>
              </div>
              <p className={catalog.settingsIntro}>
                게임을 골랐나요? 인원과 규칙을 정하고 친구들을 초대해요.
              </p>
              <form
                onSubmit={submit}
                method="post"
                aria-labelledby="game-settings-heading"
                className={styles.form}
              >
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
                    placeholder="어떤 게임을 함께할까요?"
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
                  호스트도 대기실에서 참가할 수 있어요. 참가하면 정원에 1명으로 포함돼요.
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
                    {busy ? "방을 여는 중…" : "게임방 만들기"}
                    <ArrowRight size={18} />
                  </button>
                ) : (
                  <Link className={styles.primary} href="/login?returnTo=%2Fgames">
                    로그인하고 방 만들기
                    <ArrowRight size={18} />
                  </Link>
                )}
                <small className={styles.muted}>
                  참가자는 회원가입 없이 링크로 들어올 수 있어요. 방은 24시간 동안 이용할 수 있어요.
                </small>
              </form>
            </section>
          </div>
          <div className={catalog.startGuide}>
            {[
              {
                icon: Link2,
                heading: "링크·QR로 모이기",
                text: "접속한 순서대로 입장하고, 정원이 차면 기다려요.",
              },
              {
                icon: UsersRound,
                heading: "닉네임 정하고 준비",
                text: "각자 휴대폰에서 준비 완료를 눌러요.",
              },
              {
                icon: Check,
                heading: "진행자가 시작",
                text: "최소 인원이 모이고 모두 준비하면 시작해요.",
              },
            ].map(({ icon: Icon, heading, text }) => (
              <div key={heading}>
                <Icon size={18} />
                <div>
                  <h3>{heading}</h3>
                  <p>{text}</p>
                </div>
              </div>
            ))}
          </div>
          <p className={catalog.safety}>
            <ShieldCheck size={15} /> 같은 와이파이에서도 각 브라우저를 구분해요. 같은 브라우저의
            여러 탭은 한 참가자로 연결돼요.
          </p>
          <p className={styles.templateNote}>
            {gameType === "clocktower"
              ? "모든 구슬은 서버 시드 기반 물리엔진으로 공정하게 낙하해요. 로그인 없이 1폰으로 바로 돌리거나 QR로 친구들과 동시에 관전할 수 있어요."
              : gameType === "snap-pang"
                ? "모든 라운드는 카메라로 진행해요. 카메라 영상은 내 기기 안에서만 분석하며 서버로 전송하거나 저장하지 않아요."
                : gameType === "drawing"
                  ? "그림은 게임 참가자끼리만 공유해요. 완료된 결과와 개인 자료는 종료 후 24시간 동안 볼 수 있어요."
                  : gameType === "clue"
                    ? "현재 위치를 수집하지 않아요. 문제의 정답을 지도에서 선택해요. 개인 사진은 해당 게임 참가자만 볼 수 있어요."
                    : gameType === "temperature"
                      ? "상황과 제출 결과는 이 게임의 참가자와 진행자가 결과 화면에서 확인해요."
                      : gameType === "toast"
                        ? "건배 버튼은 질문에 대한 선택이에요. 음주는 자유이며 물이나 음료로도 함께할 수 있어요."
                        : gameType === "mbti-intro"
                          ? "참가자가 입력한 MBTI는 게임 종료 후 해당 게임 참가자들에게 공개돼요."
                          : gameType === "auction"
                            ? "게임 머니는 현금으로 교환할 수 없어요. 판매자는 음수 잔액으로 진행할 수 있고, 유찰이면 매입금을 환급해요."
                            : gameType === "word-liar"
                              ? "제시어를 직접 말하지 말고 특징이나 경험으로 설명해보세요. 실제 개인 MBTI는 입력하지 않아요."
                              : gameType === "mafia"
                                ? "게임이 비밀 역할을 나눠 주고 밤 행동과 낮 투표를 집계해요. 지목된 사람이 변론을 마치면 나머지 생존자가 처형 여부를 투표하고, 승리 조건을 충족하면 게임이 끝나요."
                                : gameType === "racing"
                                  ? "링크나 QR 코드로 친구를 초대하세요. 각자 휴대폰으로 운전하고 완주 기록으로 순위를 정해요."
                                  : gameType === "ice-brawl"
                                    ? "링크나 QR 코드로 친구를 초대하세요. 각자 휴대폰을 가로로 들고 같은 빙판에서 대결해요."
                                    : "호스트가 규칙을 직접 안내하는 대기실이에요. 자동 문제·점수·승패 집계는 제공하지 않아요."}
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
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
