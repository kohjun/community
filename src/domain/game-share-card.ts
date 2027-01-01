import { CLOCKTOWER_TITLE, GAME_CATALOG } from "./game-catalog";
import { DEFAULT_FOLEY_FILM, FOLEY_FILMS } from "./foley";
import {
  CLOCKTOWER_COURSE_META,
  clocktowerOutcomeHeadline,
  type ClocktowerRankingRow,
  type ClocktowerSettings,
} from "./clocktower-game";
import { MAFIA_ROLE_META } from "./mafia-game";
import { WITNESS_ROUNDS, WITNESS_TOTAL } from "./witness";
import type { GameRoomView } from "./game-room";

// Only public end-of-game numbers and reveals belong on the exported image.
export type GameRecord =
  | { kind: "clocktower"; times: number[]; picked: boolean[]; finish: string }
  | { kind: "racing" }
  | { kind: "ice-brawl" }
  | { kind: "witness" }
  | { kind: "secret-mission" }
  | { kind: "foley" }
  | { kind: "snap-pang"; rounds: number; peaks: number[] }
  | { kind: "mafia"; day: number; alive: number }
  | { kind: "auction"; sold: number; unsold: number }
  | { kind: "toast"; matches: number; questions: number }
  | { kind: "temperature"; answer: number | null; guesses: number[]; turns: number }
  | { kind: "mbti-intro"; types: string[] }
  | { kind: "liar"; common: string; guess: string; liar: string }
  | { kind: "drawing"; pictures: number; stories: number; scored: boolean }
  | { kind: "clue"; total: number; submissions: number; nearest: number | null }
  | { kind: "lobby"; round: number };

export interface GameShareStanding {
  rank: number;
  nickname: string;
  metric: string;
  profit?: string;
  isViewer?: boolean;
}

export interface GameShareSummary {
  gameId: string;
  gameName: string;
  roomTitle: string;
  record: GameRecord;
  headline: string;
  subline: string;
  podium: GameShareStanding[];
  myHighlight: {
    nickname: string;
    rank: number | null;
    metric: string;
  } | null;
  playerCount: number;
  shareUrl: string;
  guestReturnPath: string;
}

export function resolveRoomGameId(room: GameRoomView): string {
  if (room.gameType) return room.gameType;
  if (room.clocktower) return "clocktower";
  if (room.racing) return "racing";
  if (room.iceBrawl) return "ice-brawl";
  if (room.witness) return "witness";
  if (room.secretMission) return "secret-mission";
  if (room.foley) return "foley";
  if (room.snapPang) return "snap-pang";
  if (room.mafia) return "mafia";
  if (room.drawing) return "drawing";
  if (room.clue) return "clue";
  if (room.temperature) return "temperature";
  if (room.toast) return "toast";
  if (room.auction) return "auction";
  if (room.mbtiIntro) return "mbti-intro";
  if (room.mbti?.words) return "word-liar";
  if (room.mbti) return "mbti";
  return "lobby";
}

/** True once the room has reached a finished or result scoreboard state suitable for sharing. */
export function isGameResultReady(room: GameRoomView | null | undefined): boolean {
  if (!room) return false;
  if (room.phase === "finished") return true;
  return (
    room.clocktower?.stage === "result" ||
    room.racing?.stage === "result" ||
    room.iceBrawl?.stage === "result" ||
    room.witness?.stage === "result" ||
    room.secretMission?.stage === "result" ||
    room.foley?.stage === "result" ||
    room.snapPang?.stage === "result" ||
    room.mafia?.stage === "result" ||
    room.auction?.stage === "result" ||
    room.toast?.stage === "result" ||
    room.temperature?.stage === "result" ||
    room.mbtiIntro?.stage === "result" ||
    room.mbti?.stage === "result" ||
    room.drawing?.stage === "result" ||
    room.clue?.stage === "result"
  );
}

function cleanOrigin(origin: string): string {
  try {
    return new URL(origin).origin;
  } catch {
    return "https://sliper.kr";
  }
}

function rankByScore<T extends { id: string; nickname: string; score: number }>(
  roster: readonly T[],
  viewerId: string | null,
  unit = "점",
): GameShareStanding[] {
  const sorted = [...roster].sort(
    (a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname),
  );
  let prevScore: number | null = null;
  let currentRank = 0;
  return sorted.map((player, index) => {
    if (prevScore === null || player.score !== prevScore) {
      currentRank = index + 1;
      prevScore = player.score;
    }
    return {
      rank: currentRank,
      nickname: player.nickname,
      metric: `${player.score.toLocaleString("ko-KR")}${unit}`,
      isViewer: viewerId !== null && player.id === viewerId,
    };
  });
}

function findViewerHighlight(
  standings: GameShareStanding[],
  viewerNickname: string | null,
): GameShareSummary["myHighlight"] {
  const matched = standings.find((item) => item.isViewer);
  if (matched) {
    return { nickname: matched.nickname, rank: matched.rank, metric: matched.metric };
  }
  if (viewerNickname) {
    return { nickname: viewerNickname, rank: null, metric: "참가 완료" };
  }
  return null;
}

function leaders(rows: GameShareStanding[], title: string) {
  const first = rows[0];
  if (!first) return "참가 기록";
  const count = rows.filter((row) => row.rank === first.rank).length;
  return count > 1 ? `공동 1위 ${count}명` : `${title} · ${first.nickname}`;
}

export function clocktowerShareSummary(
  rankings: ClocktowerRankingRow[],
  settings: Pick<ClocktowerSettings, "winRule" | "courseStyle">,
  origin: string,
  roomTitle = "",
  viewerId: string | null = null,
): GameShareSummary {
  const { winRule, courseStyle } = settings;
  const outcome = clocktowerOutcomeHeadline(rankings, winRule);
  const ordered = winRule === "last" || winRule === "bottom-n" ? [...rankings].reverse() : rankings;
  const standings = ordered.map((row) => ({
    rank: row.rank,
    nickname: row.label,
    metric: `${row.picked && winRule !== "ranking" ? "당첨 · " : ""}${(row.finishMs / 1000).toFixed(2)}초`,
    isViewer: viewerId !== null && row.playerId === viewerId,
  }));
  const selected = ordered.filter((r) => r.picked && winRule !== "ranking");
  const seconds = (ms: number) => (ms / 1000).toFixed(2);
  const finish =
    selected.length > 1
      ? `${seconds(Math.min(...selected.map((r) => r.finishMs)))}–${seconds(Math.max(...selected.map((r) => r.finishMs)))}초`
      : ordered[0]
        ? `${seconds(ordered[0].finishMs)}초`
        : "기록 없음";
  const top = ordered.slice(0, 5);
  return {
    gameId: "clocktower",
    gameName: CLOCKTOWER_TITLE,
    roomTitle,
    record: {
      kind: "clocktower",
      finish,
      times: top.map((r) => r.finishMs),
      picked: top.map((r) => r.picked && winRule !== "ranking"),
    },
    headline: outcome.headline,
    subline: CLOCKTOWER_COURSE_META[courseStyle].label,
    podium: standings.slice(0, 5),
    myHighlight: findViewerHighlight(standings, null),
    playerCount: rankings.length,
    shareUrl: `${cleanOrigin(origin)}/games/clocktower`,
    guestReturnPath: "/games/clocktower",
  };
}

/** Public links point to a game, never a private room or run. */
export function extractGameShareSummary(
  room: GameRoomView,
  origin = "https://sliper.kr",
): GameShareSummary {
  const gameId = resolveRoomGameId(room);
  const catalog = GAME_CATALOG.find((item) => item.id === gameId);
  const gameName = catalog?.title ?? (gameId === "mbti" ? "MBTI 라이어" : room.title);
  const safeOrigin = cleanOrigin(origin);
  const shareUrl =
    gameId === "lobby"
      ? `${safeOrigin}/games`
      : `${safeOrigin}/games?game=${encodeURIComponent(gameId)}`;
  const guestReturnPath = `/games?game=${encodeURIComponent(gameId)}`;
  const base = { gameId, gameName, roomTitle: room.title, shareUrl, guestReturnPath };
  const viewerId = room.viewer.id;
  const viewerNickname = room.viewer.nickname;

  if (room.clocktower)
    return clocktowerShareSummary(
      room.clocktower.rankings,
      room.clocktower.settings,
      origin,
      room.title,
      viewerId,
    );

  if (room.foley) {
    const { players, slots, awards, interrupted, stage } = room.foley;
    // Export only the winning nicknames and award names. A player may voice
    // several tied clips but should appear just once per category.
    const podium = (stage === "result" && !interrupted ? awards : []).flatMap((award) => {
      if (award.votes <= 0) return [];
      const winners = new Set(
        slots
          .filter((slot) => slot.submitted && award.cueIds.includes(slot.cueId))
          .map((slot) => slot.playerId),
      );
      return players
        .filter((player) => winners.has(player.id))
        .map(({ nickname }) => ({ rank: 1, nickname, metric: award.name }));
    });
    return {
      ...base,
      roomTitle: gameName,
      record: { kind: "foley" },
      headline: interrupted ? "게임 중단" : podium.length ? "효과음 시상식" : "수상자 없음",
      subline: FOLEY_FILMS[room.foley.filmId ?? DEFAULT_FOLEY_FILM].title,
      podium,
      myHighlight: null,
      playerCount: players.length,
    };
  }
  if (room.secretMission) {
    const { standings, interrupted, players } = room.secretMission;
    const rows = interrupted
      ? []
      : standings.map(({ id, nickname, rank, score }) => ({
          rank,
          nickname,
          metric: `${score}점`,
          isViewer: id === viewerId,
        }));
    const accepted = standings.reduce((total, row) => total + row.score, 0);
    return {
      ...base,
      record: { kind: "secret-mission" },
      headline: interrupted ? "게임 중단" : leaders(rows, "우승"),
      subline: interrupted
        ? "미션 확인 전 종료"
        : `${players.length}명이 함께한 비밀 작전 · 미션 ${accepted}개 성공`,
      podium: rows.slice(0, 5),
      myHighlight: findViewerHighlight(rows, null),
      playerCount: players.length,
    };
  }

  if (room.witness) {
    const { standings, interrupted } = room.witness;
    const rows = interrupted
      ? []
      : standings.map(({ id, nickname, rank, correct, timeMs }) => ({
          rank,
          nickname,
          metric: `${correct}/${WITNESS_TOTAL} · ${correct ? (timeMs / 1000).toFixed(3) + "초" : "–"}`,
          isViewer: id === viewerId,
        }));
    return {
      ...base,
      record: { kind: "witness" },
      headline: interrupted ? "게임 중단" : leaders(rows, "우승"),
      subline: `장면 ${WITNESS_ROUNDS}개 · 맞힌 문제의 답변 시간만 합산해요`,
      podium: rows.slice(0, 5),
      myHighlight: findViewerHighlight(rows, null),
      playerCount: standings.length,
    };
  }

  if (room.iceBrawl) {
    const { standings, interrupted } = room.iceBrawl;
    const rows = interrupted
      ? []
      : standings.map(({ id, nickname, rank, score, falls }) => ({
          rank,
          nickname,
          metric: `${score}점 · ${falls}회`,
          isViewer: id === viewerId,
        }));
    return {
      ...base,
      record: { kind: "ice-brawl" },
      headline: interrupted ? "경기 중단" : leaders(rows, "우승"),
      subline: `${standings.length}명 개인전 · 동점이면 물에 덜 빠진 순`,
      podium: rows.slice(0, 5),
      myHighlight: findViewerHighlight(rows, null),
      playerCount: standings.length,
    };
  }

  if (room.racing) {
    const { standings } = room.racing;
    const finishers = standings.flatMap(({ id, nickname, rank, timeMs }) =>
      rank === null || timeMs === null
        ? []
        : [
            {
              rank,
              nickname,
              metric: `${(timeMs / 1000).toFixed(3)}초`,
              isViewer: id === viewerId,
            },
          ],
    );
    const mine = standings.find((row) => row.id === viewerId);
    return {
      ...base,
      record: { kind: "racing" },
      headline: finishers.length ? leaders(finishers, "우승") : "완주 기록 없음",
      subline: `해안도로 1.5km · ${finishers.length}명 완주`,
      podium: finishers.slice(0, 5),
      myHighlight:
        mine?.timeMs === null
          ? { nickname: mine.nickname, rank: null, metric: "미완주" }
          : findViewerHighlight(finishers, null),
      playerCount: standings.length,
    };
  }

  if (room.mafia) {
    const m = room.mafia;
    const winnerTeam = m.winner;
    const headline =
      winnerTeam === "citizens"
        ? "시민 팀 승리"
        : winnerTeam === "mafia"
          ? "마피아 팀 승리"
          : winnerTeam === "jester"
            ? `광대 단독 승리 · ${m.players.find((p) => p.id === m.jesterWinnerId)?.nickname ?? "광대"}`
            : "게임 종료";
    const ranked = [...m.players].sort((a, b) => {
      const aWon =
        (winnerTeam === "jester" && a.id === m.jesterWinnerId) ||
        (winnerTeam !== "jester" && a.role && MAFIA_ROLE_META[a.role].team === winnerTeam);
      const bWon =
        (winnerTeam === "jester" && b.id === m.jesterWinnerId) ||
        (winnerTeam !== "jester" && b.role && MAFIA_ROLE_META[b.role].team === winnerTeam);
      if (aWon !== bWon) return aWon ? -1 : 1;
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      return a.nickname.localeCompare(b.nickname);
    });
    const standings: GameShareStanding[] = ranked.map((p, index) => ({
      rank: index + 1,
      nickname: p.nickname,
      metric: p.role
        ? `${MAFIA_ROLE_META[p.role].name}${p.alive ? " · 생존" : " · 탈락"}`
        : p.alive
          ? "생존"
          : "탈락",
      isViewer: viewerId !== null && p.id === viewerId,
    }));
    return {
      ...base,
      record: { kind: "mafia", day: m.day, alive: m.players.filter((p) => p.alive).length },
      headline,
      subline: `${m.day}일차 종료`,
      podium: standings.slice(0, 5),
      myHighlight: findViewerHighlight(standings, viewerNickname),
      playerCount: m.players.length,
    };
  }

  if (room.snapPang) {
    const standings = rankByScore(room.snapPang.roster, viewerId, "점");
    return {
      ...base,
      record: {
        kind: "snap-pang",
        rounds: room.snapPang.totalRounds,
        peaks: room.snapPang.history.map((r) => Math.max(0, ...r.entries.map((e) => e.points))),
      },
      headline: leaders(standings, "스냅 1위"),
      subline: "미션 합산 점수",
      podium: standings.slice(0, 5),
      myHighlight: findViewerHighlight(standings, viewerNickname),
      playerCount: room.snapPang.roster.length,
    };
  }

  if (room.auction) {
    const standings: GameShareStanding[] = [...room.auction.standings]
      .sort((a, b) => a.rank - b.rank || b.total - a.total)
      .map((item) => ({
        rank: item.rank,
        nickname: item.nickname,
        profit: `${item.profit > 0 ? "+" : ""}${item.profit.toLocaleString("ko-KR")}G`,
        metric: `${item.total.toLocaleString("ko-KR")}G`,
        isViewer: viewerId !== null && item.id === viewerId,
      }));
    const sold = room.auction.history.filter((sale) => sale.outcome === "sold").length;
    return {
      ...base,
      record: { kind: "auction", sold, unsold: room.auction.history.length - sold },
      headline: leaders(standings, "자산 1위"),
      subline: "최종 자산",
      podium: standings.slice(0, 5),
      myHighlight: findViewerHighlight(standings, viewerNickname),
      playerCount: room.auction.standings.length || room.players.length,
    };
  }

  if (room.toast) {
    const standings: GameShareStanding[] = [...room.toast.roster]
      .sort((a, b) => a.rank - b.rank || b.score - a.score)
      .map((item) => ({
        rank: item.rank,
        nickname: item.nickname,
        metric: `${item.score}점`,
        isViewer: viewerId !== null && item.id === viewerId,
      }));
    return {
      ...base,
      record: {
        kind: "toast",
        matches: room.toast.history.filter((h) => h.outcome === "matched").length,
        questions: room.toast.history.filter((h) => h.outcome !== "skipped").length,
      },
      headline: leaders(standings, "눈치 1위"),
      subline: `${room.toast.round}라운드`,
      podium: standings.slice(0, 5),
      myHighlight: findViewerHighlight(standings, viewerNickname),
      playerCount: room.toast.roster.length,
    };
  }

  if (room.temperature) {
    const standings = rankByScore(room.temperature.roster, viewerId, "점");
    const last = room.temperature.result;
    return {
      ...base,
      record: {
        kind: "temperature",
        answer: last?.mode === "basic" ? last.answer : null,
        guesses: last?.mode === "basic" ? last.guesses.map((g) => g.value) : [],
        turns: room.temperature.totalTurns,
      },
      headline: leaders(standings, "마음 일치 1위"),
      subline: room.temperature.settings.mode === "basic" ? "온도 맞히기" : "순서 추리",
      podium: standings.slice(0, 5),
      myHighlight: findViewerHighlight(standings, viewerNickname),
      playerCount: room.temperature.roster.length,
    };
  }

  if (room.mbtiIntro) {
    const winnerPlayer = room.mbtiIntro.roster.find((p) => p.id === room.mbtiIntro?.winner);
    const answers = room.mbtiIntro.answers ?? [];
    const podium: GameShareStanding[] = answers.slice(0, 5).map((item, index) => ({
      rank: index + 1,
      nickname: item.nickname,
      metric: item.mbti,
      isViewer: viewerId !== null && item.id === viewerId,
    }));
    return {
      ...base,
      record: { kind: "mbti-intro", types: answers.map((a) => a.mbti) },
      headline: winnerPlayer ? `전원 정답 · ${winnerPlayer.nickname}` : "우리의 MBTI",
      subline: `${room.mbtiIntro.round}라운드`,
      podium,
      myHighlight: viewerNickname
        ? {
            nickname: viewerNickname,
            rank: null,
            metric: room.mbtiIntro.myMbti ?? "공개 완료",
          }
        : null,
      playerCount: room.mbtiIntro.roster.length,
    };
  }

  if (room.mbti) {
    const result = room.mbti.result;
    const liarPlayer = room.mbti.roster.find((p) => p.id === room.mbti?.liarId);
    const liarWon = result?.winner === "liar";
    const podium: GameShareStanding[] = [...room.mbti.roster]
      .sort((a, b) => Number(b.id === liarPlayer?.id) - Number(a.id === liarPlayer?.id))
      .slice(0, 5)
      .map((player, idx) => ({
        rank: idx + 1,
        nickname: player.nickname,
        metric: !result ? "참가" : player.id === room.mbti?.liarId ? "라이어" : "시민",
        isViewer: viewerId !== null && player.id === viewerId,
      }));
    return {
      ...base,
      record: {
        kind: "liar",
        common: result?.common ?? "미공개",
        guess: result?.guess || "미제출",
        liar: result ? (liarPlayer?.nickname ?? "미공개") : "미공개",
      },
      headline: !result ? "추리 종료" : liarWon ? "라이어 승리" : "시민 승리",
      subline: room.mbti.words ? "공통 제시어" : "공통 MBTI",
      podium,
      myHighlight: viewerNickname
        ? {
            nickname: viewerNickname,
            rank: null,
            metric: !result
              ? "참가"
              : room.mbti.isLiar
                ? liarWon
                  ? "라이어 승리"
                  : "라이어 검거"
                : liarWon
                  ? "아쉬운 패배"
                  : "추리 성공",
          }
        : null,
      playerCount: room.mbti.roster.length,
    };
  }

  if (room.drawing) {
    const drawing = room.drawing;
    const scored = drawing.settings.scored && drawing.settings.mode !== "relay";
    const artists = drawing.revealed.flatMap((r) => [
      ...(r.image ? [r.painter] : []),
      ...(r.finalImage ? [r.finalPainter] : []),
    ]);
    const standings = scored
      ? rankByScore(drawing.roster, viewerId)
      : drawing.roster.map((p, i) => ({
          nickname: p.nickname,
          rank: i + 1,
          metric: `${artists.filter((id) => id === p.id).length}장`,
          isViewer: p.id === viewerId,
        }));
    return {
      ...base,
      record: {
        kind: "drawing",
        pictures: artists.length,
        stories: drawing.revealed.length,
        scored,
      },
      headline: scored ? leaders(standings, "그림 1위") : "우리의 그림 모음",
      subline:
        drawing.settings.mode === "relay"
          ? "그림 릴레이"
          : drawing.settings.mode === "mix"
            ? "전달 + 맞히기"
            : "실시간 그림 맞히기",
      podium: standings.slice(0, 5),
      myHighlight: findViewerHighlight(standings, viewerNickname),
      playerCount: drawing.roster.length,
    };
  }

  if (room.clue) {
    const standings = rankByScore(room.clue.roster, viewerId, "점");
    const answers = room.clue.results.flatMap((r) => r.answers);
    const distances = answers.flatMap((a) => (a.distance === null ? [] : [a.distance]));
    return {
      ...base,
      record: {
        kind: "clue",
        total: room.clue.total,
        submissions: answers.length,
        nearest: distances.length ? Math.min(...distances) : null,
      },
      headline: leaders(standings, "추리 1위"),
      subline: room.clue.settings.mode === "quiz" ? "퀴즈 추리" : "위치 추리",
      podium: standings.slice(0, 5),
      myHighlight: findViewerHighlight(standings, viewerNickname),
      playerCount: room.clue.roster.length,
    };
  }

  const fallbackStandings: GameShareStanding[] = room.players.map((player, index) => ({
    rank: index + 1,
    nickname: player.nickname ?? `플레이어 ${index + 1}`,
    metric: "함께 플레이",
    isViewer: viewerId !== null && player.id === viewerId,
  }));
  return {
    ...base,
    record: { kind: "lobby", round: room.round },
    headline: room.title,
    subline: "참가 명단",
    podium: fallbackStandings.slice(0, 10),
    myHighlight: findViewerHighlight(fallbackStandings, viewerNickname),
    playerCount: room.players.length,
  };
}
