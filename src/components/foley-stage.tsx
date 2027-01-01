"use client";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  Check,
  CircleStop,
  Clapperboard,
  Clock3,
  Headphones,
  ListMusic,
  Mic,
  Play,
  RotateCcw,
  Send,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { GameRoomView } from "@/domain/game-room";
import {
  FOLEY_AWARDS,
  DEFAULT_FOLEY_FILM,
  FOLEY_FILMS,
  type FoleyFilmId,
  FOLEY_FILM_MS,
  type FoleyView,
  type FoleyCue,
} from "@/domain/foley";
import { drawFoleyFilm } from "@/lib/foley-film";
import { drawSpaceFilm } from "@/lib/foley-film-space";
import { drawGhostFilm } from "@/lib/foley-film-ghost";
import { drawSeaFilm } from "@/lib/foley-film-sea";
import { foleyCues } from "@/domain/foley-cues";
import { captureFoley, FoleyPlayback, type FoleyTrack } from "@/lib/foley-audio";
import { soundManager, useSoundSettings } from "@/lib/soundManager";
import { useEdge } from "@/lib/useGameAudio";
import { appRequest } from "@/lib/api-client";
import styles from "./foley.module.css";

type Props = {
  room: GameRoomView;
  game: FoleyView;
  busy: boolean;
  onAction: (action: Record<string, unknown>, host?: boolean) => Promise<boolean>;
  onRecorded: (view: GameRoomView) => void;
  onRefresh: () => void;
};
type Clip = { origin: number; from: number; until: number };
type Studio = Props & {
  audio: FoleyPlayback;
  endpoint: string;
  seconds: number;
  origin: number | null;
};
const stamp = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const names = (game: FoleyView, id: number) => {
  const slot = game.slots.find((s) => s.cueId === id);
  return game.players.find((p) => p.id === slot?.playerId)?.nickname ?? "참가자";
};
const renderers = {
  store: drawFoleyFilm,
  space: drawSpaceFilm,
  ghost: drawGhostFilm,
  sea: drawSeaFilm,
};
function Film({
  filmId,
  clip,
  still = FOLEY_FILMS[filmId].still,
  message,
  live,
}: {
  filmId: FoleyFilmId;
  clip: Clip | null;
  still?: number;
  message?: string | undefined;
  live?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d", { alpha: false });
    if (!ctx) return;
    let frame = 0;
    const draw = () => {
      const now = performance.now();
      const t = clip ? Math.min(clip.until - 1, Math.max(clip.from, now - clip.origin)) : still;
      renderers[filmId](ctx, Math.max(0, Math.min(FOLEY_FILM_MS - 1, t)));
      if (clip && now < clip.origin + clip.until) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [filmId, clip, still]);
  return (
    <div className={styles.film}>
      <canvas
        ref={ref}
        width={1280}
        height={720}
        role="img"
        aria-label={FOLEY_FILMS[filmId].title + ". " + FOLEY_FILMS[filmId].synopsis}
      />
      {message && <b data-live={!!live}>{message}</b>}
    </div>
  );
}

function Heading({
  filmId,
  title,
  seconds,
}: {
  filmId: FoleyFilmId;
  title: string;
  seconds?: number;
}) {
  return (
    <header className={styles.heading}>
      <div>
        <span>
          <Clapperboard size={15} aria-hidden="true" />
          {FOLEY_FILMS[filmId].title}
        </span>
        <h2>{title}</h2>
      </div>
      {seconds !== undefined && (
        <strong role="timer">
          <Clock3 size={16} aria-hidden="true" />
          {stamp(seconds)}
        </strong>
      )}
    </header>
  );
}
function listen(audio: FoleyPlayback) {
  const ctx = audio.unlock();
  if (soundManager.getSettings().muted) soundManager.toggleMute();
  return ctx;
}

function Recording({
  game,
  room,
  audio,
  onAction,
  onRecorded,
  endpoint,
  busy,
  seconds,
  onRefresh,
}: Studio) {
  const own = game.slots.filter((s) => s.playerId === room.viewer.id);
  const left = own.filter((s) => !s.submitted);
  const count = game.slots.filter((s) => s.submitted).length;
  const [selected, choose] = useState<number | null>(null);
  const active = left.find((s) => s.cueId === selected) ?? left[0];
  const filmId = game.filmId ?? DEFAULT_FOLEY_FILM;
  const cue = active ? foleyCues(filmId)[active.cueId]! : null;
  const [takes, setTakes] = useState<Record<number, Uint8Array<ArrayBuffer>>>({});
  const take = cue ? takes[cue.id] : undefined;
  const [clip, setClip] = useState<Clip | null>(null);
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState<"idle" | "preview" | "request" | "record" | "upload">("idle");
  const [error, setError] = useState("");
  const job = useRef<AbortController | null>(null);
  const locked = busy || mode !== "idle";
  const stop = useEffectEvent(() => {
    if (mode !== "upload") cancel();
  });
  useEffect(() => {
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      job.current?.abort();
      audio.stop();
    };
  }, [audio]);
  function cancel() {
    job.current?.abort();
    job.current = null;
    audio.stop();
    setMode("idle");
    setClip(null);
    setMessage("");
  }
  function preview(c: FoleyCue, bytes?: Uint8Array) {
    cancel();
    setError("");
    const ctrl = (job.current = new AbortController());
    const from = Math.max(c.at - 550, 0);
    const until = Math.min(c.at + c.duration + 350, FOLEY_FILM_MS);
    const start = () => {
      if (ctrl.signal.aborted) return;
      const origin = performance.now() - from;
      if (bytes) audio.schedule([{ at: c.at, bytes }], origin);
      setClip({ origin, from, until });
      setMode("preview");
      setMessage(bytes ? "미리 듣기" : "장면 연습");
      const timeout = window.setTimeout(cancel, until - from);
      ctrl.signal.addEventListener("abort", () => clearTimeout(timeout));
    };
    if (bytes)
      void listen(audio)
        .resume()
        .then(start)
        .catch(() => {
          cancel();
          setError("소리를 켜고 다시 시도해주세요.");
        });
    else start();
  }
  async function record(c: FoleyCue) {
    cancel();
    setError("");
    setMode("request");
    const ctrl = (job.current = new AbortController());
    const timeout = window.setTimeout(() => ctrl.abort(), 45000);
    let interval: number | undefined;
    try {
      const data = await captureFoley(audio.unlock(), c, ctrl.signal, (at) => {
        setClip({ origin: at - c.at, from: Math.max(0, c.at - 1000), until: c.at + c.duration });
        setMode("record");
        const update = () => {
          const ms = at - performance.now();
          setMessage(
            ms > 0
              ? String(Math.ceil(ms / 1000))
              : "녹음 중 · " + (Math.max(0, c.duration + ms) / 1000).toFixed(1) + "초",
          );
        };
        update();
        interval = window.setInterval(update, 80);
      });
      if (!ctrl.signal.aborted) setTakes((old) => ({ ...old, [c.id]: data }));
    } catch (e) {
      if (job.current !== ctrl) return;
      setError(
        ctrl.signal.aborted
          ? "마이크 연결이 지연되고 있어요. 다시 시도해주세요."
          : e instanceof DOMException && e.name === "NotAllowedError"
            ? "마이크 사용이 차단됐어요. 브라우저의 사이트 설정에서 마이크를 허용해주세요."
            : e instanceof Error && !(e instanceof DOMException)
              ? e.message
              : "마이크를 사용할 수 없어요. 연결과 권한을 확인해주세요.",
      );
    } finally {
      clearTimeout(timeout);
      clearInterval(interval);
      if (job.current === ctrl) cancel();
    }
  }
  async function submit(c: FoleyCue, bytes: Uint8Array<ArrayBuffer>) {
    setMode("upload");
    setError("");
    const ctrl = (job.current = new AbortController());
    const timeout = window.setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(endpoint + "&cue=" + c.id, {
        method: "POST",
        credentials: "same-origin",
        signal: ctrl.signal,
        headers: { "content-type": "application/octet-stream" },
        body: bytes,
      });
      const result = await res.json();
      if (!res.ok || !result.ok) throw new Error(result.error?.message || "제출에 실패했어요.");
      onRecorded(result.data);
      setTakes((old) => {
        const next = { ...old };
        delete next[c.id];
        return next;
      });
      choose(null);
    } catch (e) {
      if (job.current === ctrl)
        setError(
          e instanceof Error && !(e instanceof DOMException) && !(e instanceof TypeError)
            ? e.message
            : "전송 상태를 확인한 뒤 다시 제출해주세요.",
        );
      onRefresh();
    } finally {
      clearTimeout(timeout);
      if (job.current === ctrl) cancel();
    }
  }
  function screen() {
    if (
      count < game.slots.length &&
      !window.confirm("미제출 장면은 무음으로 남아요. 지금 상영할까요?")
    )
      return;
    listen(audio);
    void onAction({ action: "foley-screen", runId: game.runId, revision: room.revision }, true);
  }
  return (
    <>
      <Heading
        filmId={filmId}
        title={cue ? "내 효과음 녹음" : own.length ? "내 녹음 완료" : "녹음 진행 상황"}
        seconds={seconds}
      />
      {cue ? (
        <div className={styles.studio}>
          <div className={styles.left}>
            <Film
              filmId={filmId}
              clip={clip}
              still={cue.at + Math.min(400, cue.duration / 2)}
              message={message}
              live={mode === "record" && message.startsWith("녹음")}
            />
            <div className={styles.steps}>
              {own.map((slot, i) => (
                <button
                  type="button"
                  key={slot.cueId}
                  disabled={locked || slot.submitted}
                  aria-pressed={cue.id === slot.cueId}
                  onClick={() => {
                    choose(slot.cueId);
                    setError("");
                  }}
                >
                  {slot.submitted && <Check aria-hidden="true" size={15} />}장면 {i + 1}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.desk}>
            <div className={styles.label}>내 역할 · {cue.duration / 1000}초</div>
            <h3>{cue.label}</h3>
            <p>{cue.hint}</p>
            {mode === "idle" ? (
              <>
                <div className={styles.buttons}>
                  <button
                    type="button"
                    className={styles.secondary}
                    data-take-preview=""
                    onClick={() => preview(cue, take)}
                  >
                    {take ? (
                      <Headphones aria-hidden="true" size={17} />
                    ) : (
                      <Play aria-hidden="true" size={17} />
                    )}
                    {take ? "미리 듣기" : "장면 보기"}
                  </button>
                  <button
                    type="button"
                    data-record-cue={cue.id}
                    className={styles.rec}
                    onClick={() => void record(cue)}
                  >
                    <Mic aria-hidden="true" size={18} />
                    {take ? "다시 녹음" : "녹음하기"}
                  </button>
                </div>
                {take && (
                  <button
                    type="button"
                    data-submit-cue={cue.id}
                    disabled={busy}
                    className={styles.primary}
                    onClick={() => void submit(cue, take)}
                  >
                    <Send aria-hidden="true" size={17} />이 소리로 제출
                  </button>
                )}
              </>
            ) : mode === "upload" ? (
              <p role="status">소리를 제출하고 있어요.</p>
            ) : (
              <button type="button" className={styles.secondary} onClick={cancel}>
                <CircleStop size={18} aria-hidden="true" />
                {mode === "preview"
                  ? "재생 중지"
                  : mode === "request"
                    ? "마이크 연결 취소"
                    : "녹음 취소"}
              </button>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <small>
              {take
                ? "제출 후에는 바꿀 수 없어요."
                : "녹음을 누르면 3초 뒤 시작해요. 본인이 낸 소리만 녹음해주세요."}{" "}
              제출한 소리는 이 방에서만 들을 수 있고 게임 시작 30분 뒤 삭제돼요.
            </small>
          </div>
        </div>
      ) : (
        <div className={styles.wait}>
          <Film filmId={filmId} clip={null} />
          <p>
            {room.isHost
              ? "녹음이 모이면 이 기기에서 상영을 시작할 수 있어요."
              : "상영을 기다려주세요. 소리는 방장 기기에서 나와요."}
          </p>
        </div>
      )}
      <div className={styles.summary}>
        <details>
          <summary>
            <ListMusic aria-hidden="true" size={17} />
            우리 방 녹음 {count} / {game.slots.length}
          </summary>
          {game.players.map((p) => (
            <p key={p.id}>
              {p.nickname} · {game.slots.filter((s) => s.playerId === p.id && s.submitted).length} /{" "}
              {game.slots.filter((s) => s.playerId === p.id).length}
            </p>
          ))}
        </details>
        {room.isHost && (
          <button
            type="button"
            data-screen-film=""
            className={styles.primary}
            disabled={!count || locked}
            onClick={screen}
          >
            <Play size={18} aria-hidden="true" />
            함께 상영하기
          </button>
        )}
      </div>
    </>
  );
}
function Cinema({ game, room, busy, onAction, audio, seconds, endpoint, origin }: Studio) {
  const filmId = game.filmId ?? DEFAULT_FOLEY_FILM;
  const cues = foleyCues(filmId);
  const screening = game.stage === "screening";
  const voting = game.stage === "voting";
  const { muted } = useSoundSettings();
  const [speaker, setSpeaker] = useState(room.isHost && !muted);
  const [needsTap, setNeedsTap] = useState(false);
  const [tracks, setTracks] = useState<{ at: number; bytes: Uint8Array; id: number }[] | null>(
    null,
  );
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [replay, setReplay] = useState<Clip | null>(null);
  const [now, setNow] = useState(() => game.serverNow);
  const [ballot, setBallot] = useState<string[]>(() => FOLEY_AWARDS.map(() => ""));
  const film = useRef<HTMLDivElement>(null);
  const available = game.slots.filter((s) => s.submitted);
  const expired = now >= game.audioExpiresAt || game.serverNow >= game.audioExpiresAt;
  const clip = useMemo(
    () => (screening && origin !== null ? { origin, from: 0, until: FOLEY_FILM_MS } : replay),
    [origin, screening, replay],
  );
  const sound = speaker && !muted;
  useEdge(game.myVotes !== null, (submitted) => {
    if (submitted && !clip) soundManager.play("vote_lock", { gameId: "foley" });
  });
  const [armed, arm] = useState(0);
  const countdown = screening ? Math.ceil((game.startsAt - now) / 1000) : 0;
  const [playingAt, setPlayingAt] = useState(0);
  useEffect(() => {
    const ref = performance.now();
    const interval = window.setInterval(
      () => {
        const time = performance.now();
        setNow(game.serverNow + time - ref);
        if (clip) setPlayingAt(Math.max(clip.from, time - clip.origin));
      },
      clip ? 100 : 1000,
    );
    return () => window.clearInterval(interval);
  }, [game.serverNow, clip]);
  useEffect(() => {
    if (!replay) return;
    const timer = window.setTimeout(
      () => setReplay(null),
      Math.max(0, replay.origin + replay.until - performance.now()),
    );
    return () => window.clearTimeout(timer);
  }, [replay]);
  useEffect(() => {
    if (expired || game.interrupted) {
      setTracks(null);
      audio.stop();
      return;
    }
    const ctrl = new AbortController();
    setError("");
    void appRequest<FoleyTrack[]>(endpoint, "GET", undefined, ctrl.signal)
      .then((rows) => {
        if (ctrl.signal.aborted) return;
        const loaded = rows.flatMap(({ cueId, audio: encoded }) => {
          if (!encoded) return [];
          const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
          return [{ at: cues[cueId]!.at, id: cueId, bytes }];
        });
        setTracks(loaded);
        if (loaded.length !== rows.length) setError("일부 소리를 불러오지 못했어요.");
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError("소리를 불러오지 못했어요.");
      });
    return () => ctrl.abort();
  }, [endpoint, audio, retry, expired, game.interrupted, cues]);
  useEffect(() => {
    if (!clip || !tracks || !sound || expired) {
      audio.stop();
      return;
    }
    const schedule = () => {
      if (document.hidden) {
        audio.stop();
        return;
      }
      const ok = audio.schedule(
        tracks.filter((t) => t.at >= clip.from && t.at < clip.until),
        clip.origin,
      );
      setNeedsTap(!ok);
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      audio.stop();
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [clip, tracks, audio, sound, expired, armed]);
  function enable() {
    setSpeaker(true);
    void listen(audio)
      .resume()
      .then(() => {
        arm((a) => a + 1);
        setNeedsTap(false);
      })
      .catch(() => setNeedsTap(true));
  }
  function play(cue?: FoleyCue) {
    enable();
    const from = cue ? Math.max(cue.at - 300, 0) : 0;
    setReplay({
      origin: performance.now() - from,
      from,
      until: cue ? cue.at + cue.duration : FOLEY_FILM_MS,
    });
    film.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  if (game.interrupted)
    return (
      <div className={styles.wait}>
        <Heading filmId={filmId} title="상영이 취소됐어요" />
        <p>제출된 녹음은 남기지 않았어요. 다음 판에서 다시 만나요.</p>
      </div>
    );
  const canVote = voting && game.players.some((p) => p.id === room.viewer.id) && !game.myVotes;
  const showTitle = screening ? "함께 상영 중" : voting ? "효과음 투표" : "우리 방 시상식";
  const subtitle = screening && countdown > 0 ? "상영까지 " + countdown + "초" : undefined;
  return (
    <>
      <Heading filmId={filmId} title={showTitle} {...(voting ? { seconds } : {})} />
      <div className={styles.theater} ref={film}>
        <Film filmId={filmId} clip={clip} message={subtitle} />
        {clip && (
          <progress
            aria-label="상영 진행"
            max={clip.until - clip.from}
            value={Math.min(clip.until - clip.from, Math.max(0, playingAt - clip.from))}
          />
        )}
        <div className={styles.controls}>
          {screening ? (
            <strong>
              {sound
                ? needsTap
                  ? "소리를 켜주세요"
                  : "이 기기에서 소리 재생"
                : "방장 기기에서 소리가 나요"}
            </strong>
          ) : (
            <button
              type="button"
              data-film-replay=""
              onClick={() => (replay ? setReplay(null) : play())}
              disabled={expired || !tracks?.length}
            >
              {replay ? (
                <CircleStop aria-hidden="true" size={17} />
              ) : (
                <RotateCcw aria-hidden="true" size={17} />
              )}
              {replay ? "재생 중지" : "전체 다시 보기"}
            </button>
          )}
          <button
            type="button"
            data-film-audio=""
            aria-pressed={sound && !needsTap}
            onClick={() => (sound && !needsTap ? setSpeaker(false) : enable())}
            disabled={expired}
          >
            {sound && !needsTap ? (
              <Volume2 aria-hidden="true" size={17} />
            ) : (
              <VolumeX aria-hidden="true" size={17} />
            )}
            {sound && !needsTap ? "소리 끄기" : "소리 켜기"}
          </button>
        </div>
        {expired ? (
          <p role="status">녹음 보관 시간이 끝났어요.</p>
        ) : error ? (
          <p role="alert">
            {error}{" "}
            <button type="button" onClick={() => setRetry((x) => x + 1)}>
              다시 불러오기
            </button>
          </p>
        ) : (
          !tracks && <p role="status">소리를 준비하고 있어요.</p>
        )}
      </div>
      {!screening && (
        <div className={styles.after}>
          {voting ? (
            <div className={styles.votes}>
              <h3>
                부문별 투표{" "}
                <span>
                  {game.voteCount} / {game.players.length}명
                </span>
              </h3>
              {canVote ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (ballot.every((v) => v !== ""))
                      void onAction({
                        action: "foley-vote",
                        runId: game.runId,
                        votes: ballot.map(Number),
                      });
                  }}
                >
                  {FOLEY_AWARDS.map((award, i) => (
                    <label key={award}>
                      {award}
                      <select
                        data-foley-vote={i}
                        required
                        value={ballot[i]}
                        onChange={(e) => {
                          const value = e.target.value;
                          setBallot((prev) => prev.map((v, index) => (index === i ? value : v)));
                        }}
                      >
                        <option value="">효과음 고르기</option>
                        {available.map((s) => (
                          <option key={s.cueId} value={s.cueId}>
                            {cues[s.cueId]!.label} · {names(game, s.cueId)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <button
                    className={styles.primary}
                    type="submit"
                    data-submit-ballot=""
                    disabled={busy || ballot.includes("")}
                  >
                    투표 제출
                  </button>
                </form>
              ) : (
                <p role="status">
                  {game.myVotes ? "투표를 마쳤어요. " : ""}다른 참가자들의 투표를 기다리고 있어요.
                </p>
              )}
              {room.isHost && (
                <button
                  type="button"
                  className={styles.link}
                  disabled={busy || !game.voteCount}
                  onClick={() => {
                    if (window.confirm("지금까지 받은 표로 시상할까요?"))
                      void onAction(
                        { action: "foley-results", runId: game.runId, revision: room.revision },
                        true,
                      );
                  }}
                >
                  지금 투표 마감
                </button>
              )}
            </div>
          ) : (
            <div className={styles.awards} data-foley-awards="">
              {game.awards.length === 0 && <p>제출된 투표가 없어 시상 없이 마쳤어요.</p>}
              {game.awards.map((a) => (
                <div key={a.name}>
                  <h3>
                    <Trophy size={18} aria-hidden="true" />
                    {a.name} · {a.votes}표
                  </h3>
                  {a.cueIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => play(cues[id])}
                      disabled={!tracks?.some((t) => t.id === id) || expired}
                    >
                      <strong>{names(game, id)}</strong>
                      <span>{cues[id]!.label}</span>
                      <Play size={16} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
          <div className={styles.credits}>
            <h3>엔딩 크레딧</h3>
            {available.map((s) => (
              <button
                type="button"
                key={s.cueId}
                disabled={!tracks?.some((t) => t.id === s.cueId) || expired}
                onClick={() => play(cues[s.cueId])}
              >
                <span>{cues[s.cueId]!.label}</span>
                <strong>{names(game, s.cueId)}</strong>
                <Play aria-hidden="true" size={15} />
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function Reel(props: Props & { audio: FoleyPlayback }) {
  const { game, room, onRefresh } = props;
  const [origin, setOrigin] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(
    Math.ceil(((game.endsAt ?? game.serverNow) - game.serverNow) / 1000),
  );
  const refresh = useEffectEvent(onRefresh);
  const stage = useRef<HTMLElement>(null);
  useEffect(() => {
    const landscape = window.matchMedia("(orientation: landscape) and (max-height: 560px)");
    function positionFilm() {
      if (landscape.matches && game.stage !== "screening")
        stage.current?.scrollIntoView({ block: "start", behavior: "instant" });
    }
    const frame = requestAnimationFrame(positionFilm);
    landscape.addEventListener("change", positionFilm);
    return () => {
      cancelAnimationFrame(frame);
      landscape.removeEventListener("change", positionFilm);
    };
  }, [game.stage]);
  const anchor = useRef<{ start: number; origin: number } | null>(null);
  useEffect(() => {
    let handle: number;
    const guess = performance.now() + game.startsAt - game.serverNow;
    const origin =
      anchor.current?.start === game.startsAt ? Math.min(guess, anchor.current.origin) : guess;
    anchor.current = { start: game.startsAt, origin };
    setOrigin(origin);
    if (game.endsAt === null) return;
    const deadline = origin + game.endsAt - game.startsAt;
    function tick() {
      const ms = Math.max(0, deadline - performance.now());
      setSeconds(Math.ceil(ms / 1000));
      if (ms === 0) refresh();
      handle = window.setTimeout(tick, ms ? Math.min(ms, 300) : 1200);
    }
    tick();
    return () => window.clearTimeout(handle);
  }, [game.serverNow, game.endsAt, game.startsAt]);
  const endpoint =
    "/api/games/" + room.id + "/foley?run=" + game.runId + (room.isHost ? "&host=1" : "");
  const studio = { ...props, endpoint, seconds, origin };
  return (
    <section ref={stage} data-foley-stage={game.stage} className={styles.stage}>
      {game.stage === "recording" ? <Recording {...studio} /> : <Cinema {...studio} />}
    </section>
  );
}
export function FoleyStage(props: Props) {
  const [audio] = useState(() => new FoleyPlayback());
  useEffect(() => () => audio.dispose(), [audio]);
  return props.game.stage === "lobby" ? null : <Reel {...props} audio={audio} />;
}
