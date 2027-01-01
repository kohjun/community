import { snapPangSettingsFrom } from "../domain/snap-pang";
import { clocktowerSettingsFrom } from "../domain/clocktower-game";
import { CLOCKTOWER_TITLE } from "../domain/game-catalog";
import { newRacing, startRacing, submitRace, tickRacing, racingView } from "./racing-game";
import {
  newIceBrawl,
  startIceBrawl,
  finishIceBrawl,
  iceBrawlView,
  type ReadIceRecord,
} from "./ice-brawl-game";
import {
  answerWitness,
  endWitness,
  newWitness,
  startWitness,
  tickWitness,
  witnessView,
} from "./witness-game";
import {
  abortSecretMission,
  actSecretMission,
  beginMissionReview,
  newSecretMission,
  secretMissionView,
  startSecretMission,
  tickSecretMission,
} from "./secret-mission-game";
import {
  abortFoley,
  finishFoleyVote,
  foleyView,
  newFoley,
  startFoley,
  startScreening,
  submitFoley,
  tickFoley,
  voteFoley,
} from "./foley-game";
import { readFoleyAudio, validateRecording, type FoleyAudioStore } from "./foley-audio";
import {
  newClocktower,
  startClocktower,
  settleClocktower,
  tickClocktower,
  abortClocktower,
  clocktowerView,
} from "./clocktower-game";
import {
  newSnapPang,
  startSnapPang,
  tickSnapPang,
  actSnapPang,
  controlSnapPang,
  abortSnapPang,
  snapPangView,
} from "./snap-pang-game";
import { mafiaSettingsFrom } from "../domain/mafia-game";
import {
  newMafia,
  startMafia,
  tickMafia,
  actMafia,
  controlMafia,
  abortMafia,
  mafiaView,
} from "./mafia-game";
import { drawingSettingsFrom, clueSettingsFrom } from "../domain/creative-games";
import {
  newDrawing,
  startDrawing,
  tickDrawing,
  actDrawing,
  drawingView,
  drawingAssignment,
  controlDrawing,
} from "./drawing-game";
import {
  newClue,
  startClue,
  tickClue,
  answerClue,
  prepareClue,
  clueView,
  clueReady,
  controlClue,
} from "./clue-game";
import { gameAssets, gameRuns } from "../db/game-room-schema";
import type { FinalizeDrawing } from "./game-drawing-finalize";
import type { InkAuthority } from "./game-ink-core";
import { randomUUID } from "node:crypto";
import { temperatureSettingsFrom } from "../domain/temperature-game";
import {
  newTemperature,
  startTemperature,
  tickTemperature,
  temperatureView,
  guessTemperature,
  submitTemperatureSituation,
  submitTemperatureOrder,
  openTemperatureGuess,
  nextTemperature,
  skipTemperature,
  abortTemperature,
} from "./temperature-game";
import { roomSettings, roomSettingsVersion } from "./game-room-settings";
import {
  newToast,
  startToast,
  askToast,
  answerToast,
  tickToast,
  nextToast,
  skipToast,
  abortToast,
  lastWordToast,
  toastView,
} from "./toast-game";
import {
  newAuction,
  startAuction,
  openAuction,
  bidAuction,
  settleAuction,
  tickAuction,
  nextAuction,
  abortAuction,
  auctionView,
} from "./auction-game";
import {
  advanceIntro,
  newIntro,
  startIntro,
  submitIntro,
  endIntroRound,
  nextIntroRound,
  introView,
} from "./mbti-intro";
import {
  newWordGame,
  newMbti,
  startMbti,
  tickMbti,
  voteMbti,
  tallyMbti,
  nextMbti,
  guessMbti,
  mbtiView,
} from "./mbti-game";
import { and, asc, desc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { Database } from "../db/connection";
import { gameRooms, gamePlayers, gameRequestLimits } from "../db/game-room-schema";
import { memberSafety } from "../db/safety-schema";
import { membershipActive } from "../domain/safety";
import {
  createGameRoomSchema,
  gameHostActionSchema,
  gamePlayerActionSchema,
  gameRoomId,
  GAME_LEASE_MS,
  GAME_MAX_QUEUE,
  GAME_ROOM_TTL_MS,
  GAME_LOBBY_HOST_TIMEOUT_MS,
  isGameLobbyHostExpired,
  type GameRoomView,
} from "../domain/game-room";
import {
  SWITCH_GAME_DEFAULTS,
  defaultAuctionRoundsForCount,
  defaultDrawingModeForCount,
  evaluateSwitchGameCompatibility,
  switchGameRoomTitle,
} from "../domain/game-room-switch";
import { evaluateContentPolicy } from "../domain/content-policy";
import { AppError, requireActor } from "./errors";
import { enforceRequestLimit } from "./request-limits";
type Room = typeof gameRooms.$inferSelect;
type Player = typeof gamePlayers.$inferSelect;
const TWO_PLAYER_GAMES = [
  "lobby",
  "drawing",
  "clue",
  "snap-pang",
  "clocktower",
  "racing",
  "ice-brawl",
  "witness",
];
export type GamePrincipal = { identityHash: string; networkHash: string; actor: string | null };
export function gameRoomService(
  db: Database,
  options: {
    now?: () => Date;
    wake?: (id: string) => Promise<void>;
    finalizeDrawing?: FinalizeDrawing;
    drawingAuthority?: (authority: InkAuthority) => Promise<void>;
    readIceRecord?: ReadIceRecord;
    foleyAudio?: () => Promise<FoleyAudioStore>;
  } = {},
) {
  const clock = options.now ?? (() => new Date());
  async function active(tx: Database, actor: string | null) {
    const id = requireActor(actor);
    const [state] = await tx.select().from(memberSafety).where(eq(memberSafety.userId, id));
    if (!membershipActive(state, clock()))
      throw new AppError("FORBIDDEN", "이용 가능한 계정으로 로그인해주세요.");
    return id;
  }
  function policy(label: string, text: string) {
    const result = evaluateContentPolicy([{ label, text }]);
    if (!result.allowed) throw new AppError("VALIDATION", result.message);
  }
  async function limit(
    tx: Database,
    roomId: string,
    subjectHash: string,
    count: number,
    now: Date,
  ) {
    const window = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
    const result = await tx
      .insert(gameRequestLimits)
      .values({ roomId, subjectHash, count: 1, windowStartedAt: window })
      .onConflictDoUpdate({
        target: [gameRequestLimits.roomId, gameRequestLimits.subjectHash],
        set: {
          windowStartedAt: window,
          count: sql`case when ${gameRequestLimits.windowStartedAt} = ${window.toISOString()}::timestamptz then ${gameRequestLimits.count} + 1 else 1 end`,
        },
        setWhere: sql`${gameRequestLimits.windowStartedAt} <> ${window.toISOString()}::timestamptz or ${gameRequestLimits.count} < ${count}`,
      })
      .returning();
    if (!result.length) throw new AppError("RATE_LIMITED", "잠시 쉬었다가 다시 시도해주세요.");
  }
  async function withRoom(
    id: string,
    context: { who: GamePrincipal; stopTemperature?: boolean },
    work: (
      tx: Database,
      room: Room,
      players: Player[],
      now: Date,
      changed: () => void,
    ) => Promise<void>,
  ) {
    const { who, stopTemperature } = context;
    const roomId = gameRoomId.parse(id);
    let dirty = false;
    let authority: InkAuthority | null = null;
    let discardRun: string | null = null;
    const view = await db.transaction(async (transaction) => {
      const tx = transaction as unknown as Database;
      await tx.execute(sql`set local statement_timeout = '5s'`);
      const [found] = await tx
        .select()
        .from(gameRooms)
        .where(eq(gameRooms.id, roomId))
        .for("update");
      if (!found) throw new AppError("NOT_FOUND", "게임방을 찾을 수 없어요.");
      const room: Room = found;
      const initialPhase = room.phase;
      const previousFoley = room.foley?.runId;
      const host = who.actor !== null && who.actor === room.hostId;
      if (who.actor !== null && !host)
        throw new AppError("FORBIDDEN", "이 방의 호스트 계정으로 로그인해주세요.");
      if (host) await active(tx, who.actor);
      const now = clock();
      if (isGameLobbyHostExpired(room, now))
        throw new AppError(
          "NOT_FOUND",
          "호스트가 5분 동안 다시 연결하지 않아 게임방이 종료됐어요.",
        );
      if (room.expiresAt <= now)
        throw new AppError("NOT_FOUND", "사용 기간이 지난 게임방이에요. 새 방을 열어주세요.");
      const players = await tx
        .select()
        .from(gamePlayers)
        .where(eq(gamePlayers.roomId, roomId))
        .orderBy(asc(gamePlayers.ticket));
      const changed = () => {
        dirty = true;
      };
      // Lobby leases free abandoned seats. During a round, membership is frozen until the host finishes.
      async function reconcile() {
        if (room.phase !== "lobby") return;
        for (const p of players) {
          if (
            ["admitted", "waiting"].includes(p.status) &&
            now.getTime() - p.lastSeenAt.getTime() >= GAME_LEASE_MS
          ) {
            if (room.intro) delete room.intro.registered[p.id];
            p.status = "left";
            p.ready = false;
            await tx
              .update(gamePlayers)
              .set({ status: "left", ready: false })
              .where(eq(gamePlayers.id, p.id));
            changed();
          }
        }
        let free = room.capacity - players.filter((p) => p.status === "admitted").length;
        for (const p of players) {
          if (free <= 0) break;
          if (p.status !== "waiting") continue;
          p.status = "admitted";
          p.ready = false;
          p.nickname = null;
          await tx
            .update(gamePlayers)
            .set({ status: p.status, ready: false, nickname: null })
            .where(eq(gamePlayers.id, p.id));
          free--;
          changed();
        }
      }
      await reconcile();
      if (
        room.phase === "playing" &&
        room.drawing?.endsAt !== null &&
        room.drawing?.endsAt !== undefined &&
        room.drawing.endsAt <= now.getTime() &&
        ["draw", "live", "judging"].includes(room.drawing.stage)
      ) {
        if (
          await options.finalizeDrawing?.(
            tx,
            room.id,
            room.drawing,
            Object.fromEntries(players.map((p) => [p.id, p.identityHash])),
            room.expiresAt,
            room.drawing.stage as "draw" | "live" | "judging",
          )
        )
          changed();
      }
      if (room.phase === "playing" && room.drawing && tickDrawing(room.drawing, now.getTime()))
        changed();
      if (room.phase === "playing" && room.clue && tickClue(room.clue, now.getTime())) changed();
      if (room.phase === "playing" && room.snapPang && tickSnapPang(room.snapPang, now.getTime()))
        changed();
      if (
        room.phase === "playing" &&
        room.secretMission &&
        tickSecretMission(room.secretMission, now.getTime())
      ) {
        if (room.secretMission.stage === "result") room.phase = "finished";
        changed();
      }
      if (room.phase === "playing" && room.foley && tickFoley(room.foley, now.getTime())) {
        if (room.foley.stage === "result") room.phase = "finished";
        changed();
      }
      if (room.phase === "playing" && room.witness && tickWitness(room.witness, now.getTime())) {
        if (room.witness.stage === "result") room.phase = "finished";
        changed();
      }
      if (room.phase === "playing" && room.mafia && tickMafia(room.mafia, now.getTime())) {
        if (room.mafia.stage === "result") room.phase = "finished";
        changed();
      }
      if (
        room.phase === "playing" &&
        (room.drawing?.stage === "result" ||
          room.clue?.stage === "result" ||
          room.snapPang?.stage === "result")
      ) {
        room.phase = "finished";
        room.expiresAt = new Date(now.getTime() + GAME_ROOM_TTL_MS);
        changed();
      }
      if (room.phase === "playing" && room.mbti && tickMbti(room.mbti, now.getTime())) changed();
      if (room.phase === "playing" && room.auction && tickAuction(room.auction, now.getTime())) {
        if (room.auction.stage === "result") room.phase = "finished";
        changed();
      }
      if (room.phase === "playing" && room.toast && tickToast(room.toast, now.getTime())) {
        if (room.toast.stage === "result") room.phase = "finished";
        changed();
      }
      if (
        !stopTemperature &&
        room.phase === "playing" &&
        room.temperature &&
        tickTemperature(room.temperature, now.getTime())
      )
        changed();
      const priorDrawingStage = room.drawing?.stage;
      await work(tx, room, players, now, changed);
      const lobbyDeadline = now.getTime() + GAME_LOBBY_HOST_TIMEOUT_MS;
      // Host requests and stream reads confirm presence. Coalesce closely spaced reads.
      const renewedLobby =
        host &&
        room.phase === "lobby" &&
        (dirty ||
          room.lobbyHostExpiresAt === null ||
          lobbyDeadline - room.lobbyHostExpiresAt.getTime() >= 5_000);
      if (renewedLobby) {
        room.lobbyHostExpiresAt = new Date(lobbyDeadline);
      }
      if (room.phase === "playing" && room.racing && tickRacing(room.racing, now.getTime())) {
        room.phase = "finished";
        changed();
      }
      if (
        room.phase === "playing" &&
        room.iceBrawl &&
        (await finishIceBrawl(room.iceBrawl, now.getTime(), options.readIceRecord))
      ) {
        room.phase = "finished";
        changed();
      }
      if (
        room.phase === "playing" &&
        room.clocktower &&
        tickClocktower(room.clocktower, now.getTime())
      ) {
        room.phase = "finished";
        changed();
      }
      if (
        room.drawing &&
        ((priorDrawingStage === "live" && room.drawing.stage === "judging") ||
          (priorDrawingStage === "draw" && room.drawing.stage === "interpret"))
      ) {
        if (
          await options.finalizeDrawing?.(
            tx,
            room.id,
            room.drawing,
            Object.fromEntries(players.map((p) => [p.id, p.identityHash])),
            room.expiresAt,
            priorDrawingStage,
          )
        )
          changed();
      }
      await reconcile();
      if (
        room.phase === "playing" &&
        (room.drawing?.stage === "result" ||
          room.clue?.stage === "result" ||
          room.snapPang?.stage === "result")
      ) {
        room.phase = "finished";
        changed();
      }
      if (
        dirty &&
        (room.drawing || room.clue || room.snapPang) &&
        room.phase === "finished" &&
        initialPhase !== "finished"
      ) {
        const endedAt =
            room.drawing?.finishedAt ??
            room.clue?.finishedAt ??
            room.snapPang?.finishedAt ??
            now.getTime(),
          runId = room.drawing?.runId ?? room.clue?.runId ?? room.snapPang?.runId;
        room.expiresAt = new Date(endedAt + GAME_ROOM_TTL_MS);
        await tx
          .update(gameAssets)
          .set({ expiresAt: room.expiresAt })
          .where(
            and(
              eq(gameAssets.roomId, room.id),
              runId ? eq(gameAssets.runId, runId) : isNull(gameAssets.runId),
            ),
          );
        if (runId)
          await tx
            .insert(gameRuns)
            .values({
              id: runId,
              roomId: room.id,
              hostId: room.hostId,
              title: room.title,
              members: Object.fromEntries(
                players
                  .filter((p) =>
                    (room.drawing?.roster ?? room.clue?.roster ?? room.snapPang?.roster ?? []).some(
                      (r) => r.id === p.id,
                    ),
                  )
                  .map((p) => [p.id, p.identityHash]),
              ),
              content: {
                drawing: room.drawing,
                clue: room.clue,
                snapPang: room.snapPang,
              },
              startedAt: room.startedAt ?? now,
              endedAt: new Date(endedAt),
              expiresAt: room.expiresAt,
            })
            .onConflictDoNothing();
      }
      if (dirty) {
        room.revision++;
        await tx
          .update(gameRooms)
          .set({
            title: room.title,
            capacity: room.capacity,
            minPlayers: room.minPlayers,
            snapPang: room.snapPang,
            clocktower: room.clocktower,
            racing: room.racing,
            iceBrawl: room.iceBrawl,
            witness: room.witness,
            secretMission: room.secretMission,
            foley: room.foley,
            mafia: room.mafia,
            drawing: room.drawing,
            clue: room.clue,
            lobbyHostExpiresAt: room.phase === "lobby" ? room.lobbyHostExpiresAt : null,
            expiresAt: room.expiresAt,
            temperature: room.temperature,
            toast: room.toast,
            auction: room.auction,
            intro: room.intro,
            mbti: room.mbti,
            phase: room.phase,
            revision: room.revision,
            round: room.round,
            nextTicket: room.nextTicket,
            startedAt: room.startedAt,
          })
          .where(eq(gameRooms.id, roomId));
      } else if (renewedLobby) {
        await tx
          .update(gameRooms)
          .set({ lobbyHostExpiresAt: room.lobbyHostExpiresAt })
          .where(eq(gameRooms.id, roomId));
      }
      if (
        dirty &&
        previousFoley &&
        (previousFoley !== room.foley?.runId || room.phase === "closed" || room.foley?.interrupted)
      )
        discardRun = previousFoley;
      const seat = players.find((p) => p.identityHash === who.identityHash);
      const me =
        host && seat?.status !== "admitted" && seat?.status !== "waiting" ? undefined : seat;
      const playerId = me?.status === "admitted" ? me.id : null;
      const admitted = players.filter((p) => p.status === "admitted");
      const waiting = players.filter((p) => p.status === "waiting");
      const access = host || (!!me && ["admitted", "waiting"].includes(me.status));
      const online = (p: Player) => now.getTime() - p.lastSeenAt.getTime() < GAME_LEASE_MS;
      const settings = roomSettings(room);
      if (room.drawing) {
        const d = room.drawing,
          live = drawingView(d, null, now.getTime()).liveCanvasId;
        const members: InkAuthority["members"] = {};
        if (room.phase === "playing") {
          for (const p of admitted) {
            const assignment = drawingAssignment(d, p.id),
              canvas = d.stage === "draw" ? (assignment?.canvasId ?? null) : live;
            members[p.id] = {
              read: canvas ? [canvas] : [],
              write:
                d.paused === null && ["draw", "live"].includes(d.stage)
                  ? (assignment?.canvasId ?? null)
                  : null,
            };
          }
          members.host = { read: live ? [live] : [], write: null };
        }
        authority = {
          roomId: room.id,
          revision: room.revision,
          phaseId: d.phaseId,
          expiresAt: Math.min(room.expiresAt.getTime(), now.getTime() + 120000),
          members,
        };
      }
      return {
        settings: access ? settings : null,
        snapPang:
          room.snapPang && (host || me?.status === "admitted") && room.phase !== "closed"
            ? snapPangView(room.snapPang, playerId, now.getTime())
            : null,
        clocktower:
          room.clocktower && (host || me?.status === "admitted") && room.phase !== "closed"
            ? clocktowerView(room.clocktower, now.getTime())
            : null,
        racing:
          room.racing && (host || me?.status === "admitted") && room.phase !== "closed"
            ? racingView(room.racing, now.getTime())
            : null,
        foley:
          room.foley && (host || me?.status === "admitted") && room.phase !== "closed"
            ? foleyView(room.foley, playerId, now.getTime())
            : null,
        secretMission:
          room.secretMission && (host || me?.status === "admitted") && room.phase !== "closed"
            ? secretMissionView(room.secretMission, playerId, now.getTime())
            : null,
        witness:
          room.witness && (host || me?.status === "admitted") && room.phase !== "closed"
            ? witnessView(room.witness, playerId, now.getTime())
            : null,
        iceBrawl:
          room.iceBrawl && (host || me?.status === "admitted") && room.phase !== "closed"
            ? iceBrawlView(room.iceBrawl, now.getTime())
            : null,
        mafia:
          room.mafia && (host || me?.status === "admitted") && room.phase !== "closed"
            ? mafiaView(room.mafia, playerId, now.getTime())
            : null,
        drawing:
          room.drawing && (host || me?.status === "admitted") && room.phase !== "closed"
            ? drawingView(room.drawing, playerId, now.getTime())
            : null,
        clue:
          room.clue && (host || me?.status === "admitted") && room.phase !== "closed"
            ? clueView(room.clue, playerId, now.getTime(), host ? room.hostId : null)
            : null,
        temperature:
          room.temperature && (host || me?.status === "admitted") && room.phase !== "closed"
            ? temperatureView(room.temperature, playerId, now.getTime())
            : null,
        settingsVersion: access ? roomSettingsVersion(room) : null,
        toast:
          room.toast && (host || me?.status === "admitted") && room.phase !== "closed"
            ? toastView(room.toast, playerId, now.getTime())
            : null,
        gameType: settings.gameType,
        auction:
          room.auction && (host || me?.status === "admitted") && room.phase !== "closed"
            ? auctionView(room.auction, playerId, now.getTime())
            : null,
        mbtiIntro:
          room.intro && (host || me?.status === "admitted") && room.phase !== "closed"
            ? introView(room.intro, playerId, now.getTime())
            : null,
        mbti:
          room.mbti && (host || me?.status === "admitted") && room.phase !== "closed"
            ? mbtiView(room.mbti, playerId, now.getTime())
            : null,
        id: room.id,
        title:
          settings.gameType === "clocktower" && room.title === "시계탑 드롭 3D"
            ? CLOCKTOWER_TITLE
            : room.title,
        capacity: room.capacity,
        minPlayers: room.minPlayers,
        phase: room.phase,
        revision: room.revision,
        round: room.round,
        startedAt: room.startedAt?.toISOString() ?? null,
        expiresAt: room.expiresAt.toISOString(),
        isHost: host,
        canStart:
          host &&
          room.phase === "lobby" &&
          me?.status !== "waiting" &&
          admitted.length >= room.minPlayers &&
          (!room.clue ||
            clueReady(
              room.clue,
              admitted.map((p) => p.id),
            )) &&
          (!room.auction || admitted.length < room.auction.settings.maxRounds) &&
          admitted.every(
            (p) =>
              p.ready &&
              !!p.nickname &&
              online(p) &&
              (!room.intro || !!room.intro.registered[p.id]),
          ),
        waitingCount: waiting.length,
        readyCount: admitted.filter((p) => p.ready).length,
        viewer: {
          id: me?.id ?? null,
          status: me?.status ?? (host ? "host" : "new"),
          nickname: me?.nickname ?? null,
          ready: me?.ready ?? false,
          queuePosition: me?.status === "waiting" ? waiting.indexOf(me) + 1 : null,
        },
        players: access
          ? admitted.map((p) => ({
              id: p.id,
              nickname: p.nickname,
              ready: p.ready,
              online: online(p),
            }))
          : [],
        waiting: host ? waiting.map((p, i) => ({ id: p.id, position: i + 1 })) : [],
      } satisfies GameRoomView;
    });
    // Publish only after COMMIT. Hints contain a room UUID, never players or credentials.
    if (discardRun && options.foleyAudio) {
      try {
        await (await options.foleyAudio()).clear(discardRun);
      } catch {
        /* The old run is already inaccessible and Redis also enforces a hard expiry. */
      }
    }
    if (authority) await options.drawingAuthority?.(authority);
    if (dirty) await options.wake?.(roomId);
    return view;
  }
  return {
    async mine(actor: string | null) {
      const id = await active(db, actor);
      const now = clock();
      return db
        .select({
          id: gameRooms.id,
          title: gameRooms.title,
          phase: gameRooms.phase,
          expiresAt: gameRooms.expiresAt,
        })
        .from(gameRooms)
        .where(
          and(
            eq(gameRooms.hostId, id),
            gt(gameRooms.expiresAt, now),
            or(
              ne(gameRooms.phase, "lobby"),
              isNull(gameRooms.lobbyHostExpiresAt),
              gt(gameRooms.lobbyHostExpiresAt, now),
            ),
          ),
        )
        .orderBy(desc(gameRooms.createdAt), desc(gameRooms.id))
        .limit(12);
    },
    async create(actor: string | null, input: unknown) {
      const hostId = await active(db, actor);
      const value = createGameRoomSchema.parse(input);
      if (
        !TWO_PLAYER_GAMES.includes(value.gameType) &&
        (value.minPlayers < 3 || value.capacity < 3)
      )
        throw new AppError("VALIDATION", "이 게임은 최소 3명으로 설정해주세요.");
      policy("방 제목", value.title);
      await enforceRequestLimit(db, hostId, "game-create", 5);
      const created = clock().getTime();
      const [room] = await db
        .insert(gameRooms)
        .values({
          title: value.title,
          capacity: value.capacity,
          minPlayers: value.minPlayers,
          snapPang:
            value.gameType === "snap-pang" ? newSnapPang(snapPangSettingsFrom(value)) : null,
          clocktower:
            value.gameType === "clocktower" ? newClocktower(clocktowerSettingsFrom(value)) : null,
          racing: value.gameType === "racing" ? newRacing() : null,
          iceBrawl: value.gameType === "ice-brawl" ? newIceBrawl() : null,
          witness: value.gameType === "witness" ? newWitness() : null,
          secretMission: value.gameType === "secret-mission" ? newSecretMission() : null,
          foley: value.gameType === "foley" ? newFoley(value.foleyFilm) : null,
          mafia: value.gameType === "mafia" ? newMafia(mafiaSettingsFrom(value)) : null,
          drawing: value.gameType === "drawing" ? newDrawing(drawingSettingsFrom(value)) : null,
          clue: value.gameType === "clue" ? newClue(clueSettingsFrom(value)) : null,
          temperature:
            value.gameType === "temperature"
              ? newTemperature(temperatureSettingsFrom(value))
              : null,
          toast:
            value.gameType === "toast"
              ? newToast({
                  mode: value.toastMode,
                  rounds: value.toastRounds,
                  answerSeconds: value.toastAnswerSeconds,
                })
              : null,
          auction:
            value.gameType === "auction"
              ? newAuction({
                  maxRounds: value.auctionRounds,
                  initialMoney: value.auctionInitialMoney,
                  bidSeconds: value.auctionBidSeconds,
                })
              : null,
          intro: value.gameType === "mbti-intro" ? newIntro(value.maxRounds) : null,
          mbti:
            value.gameType === "word-liar"
              ? newWordGame(value.wordCategory, value.wordMode)
              : value.gameType === "mbti"
                ? newMbti(value.revealLiar)
                : null,
          hostId,
          lobbyHostExpiresAt: new Date(created + GAME_LOBBY_HOST_TIMEOUT_MS),
          expiresAt: new Date(created + GAME_ROOM_TTL_MS),
        })
        .returning({ id: gameRooms.id });
      return { id: room!.id };
    },
    async recordFoley(
      id: string,
      who: GamePrincipal,
      runId: string,
      cueId: number,
      bytes: Uint8Array,
    ) {
      validateRecording(cueId, bytes);
      return withRoom(id, { who }, async (tx, room, players, now, changed) => {
        const me = players.find(
          (p) => p.identityHash === who.identityHash && p.status === "admitted",
        );
        if (!me || room.phase !== "playing" || !room.foley)
          throw new AppError("FORBIDDEN", "이번 게임에 참가한 사람만 녹음할 수 있어요.");
        await limit(tx, room.id, who.identityHash, 50, now);
        submitFoley(room.foley, me.id, { runId, cueId }, now.getTime());
        // Under the room lock, write before publishing. A failed SET rolls
        // back submission; an uncommitted blob expires without being readable.
        if (!options.foleyAudio) throw new AppError("INTERNAL", "녹음 저장소를 준비 중이에요.");
        await (
          await options.foleyAudio()
        ).put(runId, cueId, bytes, room.foley.audioExpiresAt - now.getTime());
        changed();
      });
    },
    async foleyTracks(id: string, who: GamePrincipal, runId: string) {
      const view = await withRoom(id, { who }, async () => {});
      if (!options.foleyAudio) throw new AppError("INTERNAL", "녹음 저장소를 준비 중이에요.");
      if (!view.isHost && !view.foley?.players.some((p) => p.id === view.viewer.id))
        throw new AppError("FORBIDDEN", "이번 게임에 참가한 사람만 들을 수 있어요.");
      return readFoleyAudio(view.foley, runId, options.foleyAudio);
    },
    read(id: string, who: GamePrincipal) {
      return withRoom(id, { who }, async () => {});
    },
    connect(id: string, who: GamePrincipal, play = false) {
      return withRoom(id, { who }, async (tx, room, players, now, changed) => {
        const host = who.actor === room.hostId;
        if (play && !host) throw new AppError("FORBIDDEN", "방을 만든 호스트만 사용할 수 있어요.");
        if (host && !play && room.phase === "closed") return;
        if (room.phase === "closed") throw new AppError("CONFLICT", "종료된 게임방이에요.");
        const me = players.find((p) => p.identityHash === who.identityHash);
        if (me?.status === "kicked")
          throw new AppError("FORBIDDEN", "진행자가 이 기기의 입장을 제한했어요.");
        if (me && ["admitted", "waiting"].includes(me.status)) {
          me.lastSeenAt = now;
          await tx.update(gamePlayers).set({ lastSeenAt: now }).where(eq(gamePlayers.id, me.id));
          return;
        }
        if (host && !play) return;
        if (host && room.phase !== "lobby")
          throw new AppError("CONFLICT", "대기실에서 플레이어로 참가할 수 있어요.");
        await limit(tx, room.id, who.identityHash, 20, now);
        await limit(tx, room.id, who.networkHash, 180, now);
        if (players.filter((p) => p.status === "waiting").length >= GAME_MAX_QUEUE)
          throw new AppError("CONFLICT", "대기열이 가득 찼어요. 잠시 후 다시 접속해주세요.");
        // Room row lock serializes ticket allocation and admission across all server instances.
        if (!me && players.length >= 500)
          throw new AppError("RATE_LIMITED", "이 방의 접속 한도에 도달했어요. 새 방을 열어주세요.");
        const ticket = room.nextTicket++;
        if (me) {
          Object.assign(me, {
            ticket,
            status: "waiting",
            ready: false,
            nickname: null,
            lastSeenAt: now,
            joinedAt: now,
          });
          await tx
            .update(gamePlayers)
            .set({
              ticket,
              status: "waiting",
              ready: false,
              nickname: null,
              lastSeenAt: now,
              joinedAt: now,
            })
            .where(eq(gamePlayers.id, me.id));
          players.sort((a, b) => a.ticket - b.ticket);
        } else {
          const [created] = await tx
            .insert(gamePlayers)
            .values({
              roomId: room.id,
              identityHash: who.identityHash,
              ticket,
              status: "waiting",
              lastSeenAt: now,
              joinedAt: now,
            })
            .returning();
          players.push(created!);
        }
        changed();
      });
    },
    player(id: string, who: GamePrincipal, input: unknown) {
      const value = gamePlayerActionSchema.parse(input);
      if (value.action === "nickname" || value.action === "intro-profile")
        policy("닉네임", value.nickname);
      if (value.action === "drawing-text" || value.action === "drawing-guess")
        policy("게임 문장", value.text);
      if (value.action === "clue-question") {
        policy("문제 이름", value.label);
        policy("사진 이야기", value.story);
        for (const c of value.choices ?? []) policy("문제 보기", c);
      }
      if (value.action === "word-guess") policy("정답 입력", value.guess);
      if (value.action === "toast-question") policy("건배 질문", value.question);
      if (value.action === "temperature-situation") policy("상황", value.text);
      return withRoom(id, { who }, async (tx, room, players, now, changed) => {
        const me = players.find((p) => p.identityHash === who.identityHash);
        if (!me || !["admitted", "waiting"].includes(me.status)) {
          if (who.actor === room.hostId && value.action === "heartbeat") return;
          throw new AppError("FORBIDDEN", "먼저 게임방에 입장해주세요.");
        }
        if (room.phase === "closed") throw new AppError("CONFLICT", "종료된 게임방이에요.");
        await limit(tx, room.id, who.identityHash, 50, now);
        if (value.action === "foley-vote") {
          if (room.phase !== "playing" || !room.foley || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "효과음 제작소 참가자만 투표할 수 있어요.");
          if (voteFoley(room.foley, me.id, value, now.getTime())) {
            if (room.foley.stage === "result") room.phase = "finished";
            changed();
          }
          return;
        }
        if (value.action === "mission-claim" || value.action === "mission-confirm") {
          if (room.phase !== "playing" || !room.secretMission || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "진행 중인 몰래 미션 참가자만 기록할 수 있어요.");
          if (actSecretMission(room.secretMission, me.id, value, now.getTime())) {
            if (room.secretMission.stage === "result") room.phase = "finished";
            changed();
          }
          return;
        }
        if (value.action === "witness-answer") {
          if (room.phase !== "playing" || !room.witness || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "목격자는 10초 참가자만 답할 수 있어요.");
          if (answerWitness(room.witness, me.id, value, now.getTime())) changed();
          return;
        }
        if (value.action === "racing-finish") {
          if (!room.racing || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "코스트 러시 참가자만 기록을 제출할 수 있어요.");
          if (submitRace(room.racing, me.id, value, now.getTime())) changed();
          return;
        }
        if (
          value.action === "snap-color" ||
          value.action === "snap-object" ||
          value.action === "snap-face-copy" ||
          value.action === "snap-tension"
        ) {
          if (room.phase !== "playing" || !room.snapPang || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "진행 중인 스냅 팡 3D 참가자만 제출할 수 있어요.");
          actSnapPang(room.snapPang, me.id, value, now.getTime());
          changed();
          return;
        }
        if (
          value.action === "mafia-ack" ||
          value.action === "mafia-night" ||
          value.action === "mafia-skip-day" ||
          value.action === "mafia-vote" ||
          value.action === "mafia-defense-done" ||
          value.action === "mafia-final-vote"
        ) {
          if (room.phase !== "playing" || !room.mafia || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "진행 중인 마피아 게임 참가자만 행동할 수 있어요.");
          actMafia(room.mafia, me.id, value, now.getTime());
          if (room.mafia.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (
          value.action === "drawing-choose" ||
          value.action === "drawing-text" ||
          value.action === "drawing-image" ||
          value.action === "drawing-guess" ||
          value.action === "drawing-judge" ||
          value.action === "drawing-vote" ||
          value.action === "clue-answer" ||
          value.action === "clue-question"
        ) {
          if (me.status !== "admitted")
            throw new AppError("FORBIDDEN", "입장한 참가자만 참여할 수 있어요.");
          if (value.action === "clue-question") {
            if (!room.clue || room.phase !== "lobby")
              throw new AppError("CONFLICT", "단서각 대기실에서 출제해주세요.");
            const [asset] = await tx
              .select()
              .from(gameAssets)
              .where(
                and(
                  eq(gameAssets.id, value.assetId),
                  eq(gameAssets.roomId, room.id),
                  eq(gameAssets.uploaderHash, who.identityHash),
                  eq(gameAssets.status, "ready"),
                  isNull(gameAssets.runId),
                ),
              );
            if (!asset) throw new AppError("VALIDATION", "처리가 완료된 내 자료를 선택해주세요.");
            prepareClue(
              room.clue,
              {
                id: randomUUID(),
                assetId: asset.id,
                basicAsset: null,
                media:
                  asset.kind === "audio" ? "audio" : asset.kind === "video" ? "video" : "photo",
                authorId: me.id,
                label: value.label,
                story: value.story,
                point: value.point ?? null,
                choices: value.choices ?? null,
                correctChoice: value.correctChoice ?? null,
                credit: null,
              },
              me.id,
              who.actor === room.hostId,
            );
          } else if (value.action === "clue-answer") {
            if (!room.clue || room.phase !== "playing")
              throw new AppError("CONFLICT", "진행 중인 단서각에서 제출해주세요.");
            answerClue(room.clue, me.id, value.runId, value.phaseId, value, now.getTime());
          } else {
            if (!room.drawing || room.phase !== "playing")
              throw new AppError("CONFLICT", "진행 중인 낙서톡에서 제출해주세요.");
            if (value.action === "drawing-image") {
              const [asset] = await tx
                .select()
                .from(gameAssets)
                .where(
                  and(
                    eq(gameAssets.id, value.assetId),
                    eq(gameAssets.roomId, room.id),
                    eq(gameAssets.uploaderHash, who.identityHash),
                    eq(gameAssets.status, "ready"),
                    eq(gameAssets.runId, value.runId),
                  ),
                );
              if (!asset || asset.kind !== "drawing" || asset.phaseId !== value.phaseId)
                throw new AppError("VALIDATION", "현재 단계에 그린 내 그림을 제출해주세요.");
            }
            actDrawing(room.drawing, me.id, value, now.getTime());
          }
          changed();
          return;
        }
        if (
          value.action === "toast-question" ||
          value.action === "toast-answer" ||
          value.action === "toast-last-word"
        ) {
          if (!room.toast || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "이번 게임에 입장한 참가자만 선택할 수 있어요.");
          if (value.action === "toast-last-word")
            lastWordToast(room.toast, me.id, value.targetId, value.turn);
          else {
            if (room.phase !== "playing")
              throw new AppError("CONFLICT", "진행 중인 게임에서 선택해주세요.");
            if (value.action === "toast-question")
              askToast(room.toast, me.id, value.turn, value.question, now.getTime());
            else
              answerToast(
                room.toast,
                me.id,
                value.turn,
                value.cheers,
                value.prediction,
                now.getTime(),
              );
          }
          if (room.toast.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (
          value.action === "temperature-guess" ||
          value.action === "temperature-situation" ||
          value.action === "temperature-order"
        ) {
          if (room.phase !== "playing" || !room.temperature || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "이번 게임에 입장한 참가자만 제출할 수 있어요.");
          if (value.action === "temperature-guess")
            guessTemperature(room.temperature, me.id, value.runId, value.turn, value.value);
          else if (value.action === "temperature-situation")
            submitTemperatureSituation(
              room.temperature,
              me.id,
              value.runId,
              value.turn,
              value.text,
              value.value,
              now.getTime(),
            );
          else
            submitTemperatureOrder(room.temperature, me.id, value.runId, value.turn, value.order);
          changed();
          return;
        }
        if (value.action === "auction-bid") {
          if (room.phase !== "playing" || !room.auction || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "이번 경매에 입장한 참가자만 입찰할 수 있어요.");
          bidAuction(room.auction, me.id, value.round, value.amount, now.getTime());
          changed();
          return;
        }
        if (value.action === "intro-turn-done") {
          if (room.phase !== "playing" || !room.intro || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "이번 게임 참가자만 진행할 수 있어요.");
          advanceIntro(room.intro, me.id, value.round, value.turn, now.getTime());
          changed();
          return;
        }
        if (value.action === "intro-submit") {
          if (room.phase !== "playing" || !room.intro || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "이번 게임 참가자만 제출할 수 있어요.");
          submitIntro(room.intro, me.id, value.round, value.guesses);
          if (room.intro.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (
          value.action === "mbti-vote" ||
          value.action === "mbti-guess" ||
          value.action === "word-guess"
        ) {
          if (room.phase !== "playing" || !room.mbti || me.status !== "admitted")
            throw new AppError("FORBIDDEN", "이번 게임에 입장한 참가자만 참여할 수 있어요.");
          if (value.action === "mbti-vote") voteMbti(room.mbti, me.id, value.cycle, value.target);
          else {
            if ((value.action === "word-guess") !== !!room.mbti.words)
              throw new AppError("CONFLICT", "현재 게임의 정답 입력 방식을 사용해주세요.");
            guessMbti(room.mbti, me.id, value.cycle, value.guess);
            room.phase = "finished";
          }
          changed();
          return;
        }
        if (value.action === "heartbeat") {
          await tx.update(gamePlayers).set({ lastSeenAt: now }).where(eq(gamePlayers.id, me.id));
          me.lastSeenAt = now;
          return;
        }
        if (value.action === "leave") {
          if (who.actor === room.hostId && room.phase !== "lobby")
            throw new AppError("CONFLICT", "대기실에서 플레이어 참가를 취소할 수 있어요.");
          if (room.intro && room.phase === "lobby") delete room.intro.registered[me.id];
          me.status = "left";
          me.ready = false;
        } else {
          if (room.phase !== "lobby" || me.status !== "admitted")
            throw new AppError("CONFLICT", "대기실에 입장한 후 설정할 수 있어요.");
          if (value.action === "nickname" || value.action === "intro-profile") {
            if (
              players.some(
                (p) =>
                  p.id !== me.id &&
                  p.status === "admitted" &&
                  p.nickname?.toLowerCase() === value.nickname.toLowerCase(),
              )
            )
              throw new AppError("CONFLICT", "이미 사용 중인 닉네임이에요.");
            if (value.action === "intro-profile") {
              if (!room.intro) throw new AppError("CONFLICT", "자기소개 게임이 아니에요.");
              room.intro.registered[me.id] = value.mbti;
            }
            me.nickname = value.nickname;
            me.ready = false;
          } else {
            if (!me.nickname) throw new AppError("VALIDATION", "닉네임을 먼저 정해주세요.");
            if (value.ready && room.intro && !room.intro.registered[me.id])
              throw new AppError("VALIDATION", "내 MBTI를 먼저 저장해주세요.");
            me.ready = value.ready;
          }
        }
        me.lastSeenAt = now;
        await tx
          .update(gamePlayers)
          .set({ status: me.status, nickname: me.nickname, ready: me.ready, lastSeenAt: now })
          .where(eq(gamePlayers.id, me.id));
        changed();
      });
    },
    host(id: string, who: GamePrincipal, input: unknown) {
      const value = gameHostActionSchema.parse(input);
      if (value.action === "settings") policy("방 제목", value.settings.title);
      const context = {
        who,
        stopTemperature: value.action === "finish" || value.action === "close",
      };
      return withRoom(id, context, async (tx, room, players, now, changed) => {
        if (!who.actor || who.actor !== room.hostId)
          throw new AppError("FORBIDDEN", "이 방의 호스트만 진행할 수 있어요.");
        await limit(tx, room.id, who.identityHash, 50, now);
        if (value.action === "settings") {
          if (room.phase !== "lobby")
            throw new AppError(
              "CONFLICT",
              "대기실에서만 설정을 변경할 수 있어요. 게임 종료 후 다음 라운드를 준비해주세요.",
            );
          if (roomSettingsVersion(room) !== value.settingsVersion)
            throw new AppError(
              "CONFLICT",
              "다른 창에서 설정을 변경했어요. 최신 설정을 불러온 뒤 다시 저장해주세요.",
            );
          const previous = roomSettings(room),
            config = value.settings;
          if (config.gameType !== previous.gameType)
            throw new AppError(
              "VALIDATION",
              "이 방의 게임 종류는 바꿀 수 없어요. 현재 게임의 옵션을 변경해주세요.",
            );
          const joined = players.filter((p) => p.status === "admitted").length;
          if (
            !TWO_PLAYER_GAMES.includes(config.gameType) &&
            (config.capacity < 3 || config.minPlayers < 3)
          )
            throw new AppError("VALIDATION", "이 게임은 최소 3명으로 설정해주세요.");
          if (config.capacity < joined)
            throw new AppError("CONFLICT", `현재 입장한 ${joined}명보다 정원을 줄일 수 없어요.`);
          if (room.auction && config.auctionRounds <= joined)
            throw new AppError("VALIDATION", "경매 라운드 수는 현재 참가자 수보다 많아야 해요.");
          const candidate = {
            ...room,
            title: config.title,
            capacity: config.capacity,
            minPlayers: config.minPlayers,
          };
          if (room.snapPang) candidate.snapPang = newSnapPang(snapPangSettingsFrom(config));
          if (room.clocktower) candidate.clocktower = newClocktower(clocktowerSettingsFrom(config));
          if (room.mafia) candidate.mafia = newMafia(mafiaSettingsFrom(config));
          if (room.foley && config.foleyFilm)
            candidate.foley = { ...room.foley, filmId: config.foleyFilm };
          if (room.drawing) candidate.drawing = newDrawing(drawingSettingsFrom(config));
          if (room.clue) {
            candidate.clue = newClue(clueSettingsFrom(config));
            if (config.clueMode === room.clue.settings.mode)
              candidate.clue.prepared = room.clue.prepared;
          }
          if (room.temperature)
            candidate.temperature = newTemperature(temperatureSettingsFrom(config));
          if (room.toast)
            candidate.toast = newToast({
              mode: config.toastMode,
              rounds: config.toastRounds,
              answerSeconds: config.toastAnswerSeconds,
            });
          if (room.auction)
            candidate.auction = newAuction({
              maxRounds: config.auctionRounds,
              initialMoney: config.auctionInitialMoney,
              bidSeconds: config.auctionBidSeconds,
            });
          if (room.intro)
            candidate.intro = {
              ...newIntro(config.maxRounds),
              registered: { ...room.intro.registered },
            };
          if (room.mbti)
            candidate.mbti = room.mbti.words
              ? newWordGame(config.wordCategory, config.wordMode)
              : newMbti(config.revealLiar);
          if (roomSettingsVersion(candidate) === value.settingsVersion) return;
          Object.assign(room, candidate);
          // Readiness, nickname, MBTI registrations and admission order are preserved.
          changed();
          return;
        }
        if (value.action === "clue-question") {
          if (!room.clue || room.phase !== "lobby" || room.clue.settings.mode === "member")
            throw new AppError("CONFLICT", "호스트 직접 출제 대기실에서 사용해주세요.");
          const [asset] = await tx
            .select()
            .from(gameAssets)
            .where(
              and(
                eq(gameAssets.id, value.assetId),
                eq(gameAssets.roomId, room.id),
                eq(gameAssets.uploaderHash, who.identityHash),
                eq(gameAssets.status, "ready"),
                isNull(gameAssets.runId),
              ),
            );
          if (!asset) throw new AppError("VALIDATION", "처리가 완료된 내 자료를 선택해주세요.");
          const owner =
            players.find((p) => p.identityHash === who.identityHash && p.status === "admitted")
              ?.id ?? room.hostId;
          prepareClue(
            room.clue,
            {
              id: randomUUID(),
              assetId: asset.id,
              basicAsset: null,
              media: asset.kind === "audio" ? "audio" : asset.kind === "video" ? "video" : "photo",
              authorId: owner,
              label: value.label,
              story: value.story,
              point: value.point ?? null,
              choices: value.choices ?? null,
              correctChoice: value.correctChoice ?? null,
              credit: null,
            },
            owner,
            true,
          );
          changed();
          return;
        }
        if (
          (value.action === "start" && room.phase === "playing") ||
          (value.action === "finish" && room.phase === "finished") ||
          (value.action === "close" && room.phase === "closed")
        )
          return;
        if (value.action === "clocktower-complete") {
          const clocktower = room.clocktower;
          if (!clocktower || clocktower.phaseId !== value.phaseId || room.phase === "closed")
            throw new AppError("CONFLICT", "현재 진행 중인 시계탑 드롭이 아니에요.");
          if (clocktower.stage === "result") return;
          if (room.phase !== "playing" || clocktower.stage !== "running")
            throw new AppError("CONFLICT", "현재 진행 중인 시계탑 드롭이 아니에요.");
          // Room counters can change while the same race is running. The phase identifies the run.
          settleClocktower(clocktower, now.getTime());
          room.phase = "finished";
          changed();
          return;
        }
        if (room.revision !== value.revision)
          throw new AppError("CONFLICT", "참가 현황이 바뀌었어요. 최신 상태에서 다시 눌러주세요.");
        if (room.phase === "closed") throw new AppError("CONFLICT", "종료된 게임방이에요.");
        if (value.action === "foley-screen" || value.action === "foley-results") {
          if (room.phase !== "playing" || !room.foley || room.foley.runId !== value.runId)
            throw new AppError("CONFLICT", "현재 진행 중인 효과음 제작소가 아니에요.");
          if (value.action === "foley-screen") startScreening(room.foley, now.getTime());
          else finishFoleyVote(room.foley, now.getTime());
          if (room.foley.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (value.action === "mission-review") {
          if (room.phase !== "playing" || !room.secretMission)
            throw new AppError("CONFLICT", "진행 중인 몰래 미션이 없어요.");
          beginMissionReview(room.secretMission, now.getTime());
          if (room.secretMission.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (
          value.action === "temperature-open" ||
          value.action === "temperature-skip" ||
          value.action === "temperature-next"
        ) {
          if (room.phase !== "playing" || !room.temperature)
            throw new AppError("CONFLICT", "진행 중인 마음의 온도 게임이 아니에요.");
          if (value.action === "temperature-open")
            openTemperatureGuess(room.temperature, value.turn, now.getTime());
          else if (value.action === "temperature-skip")
            skipTemperature(room.temperature, value.turn);
          else nextTemperature(room.temperature, value.turn, now.getTime());
          if (room.temperature.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (value.action === "toast-next" || value.action === "toast-skip") {
          if (room.phase !== "playing" || !room.toast)
            throw new AppError("CONFLICT", "진행 중인 건배 게임이 아니에요.");
          if (value.action === "toast-next") nextToast(room.toast, value.turn);
          else skipToast(room.toast, value.turn);
          if (room.toast.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (
          value.action === "auction-open" ||
          value.action === "auction-close" ||
          value.action === "auction-next"
        ) {
          if (room.phase !== "playing" || !room.auction || room.auction.round !== value.round)
            throw new AppError("CONFLICT", "진행 중인 경매의 현재 라운드에서 눌러주세요.");
          if (value.action === "auction-open")
            openAuction(room.auction, value.round, now.getTime());
          else if (value.action === "auction-next") nextAuction(room.auction, value.round);
          else {
            if (room.auction.stage !== "bidding")
              throw new AppError("CONFLICT", "입찰 중에만 마감할 수 있어요.");
            settleAuction(room.auction);
          }
          if (room.auction.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (
          value.action === "intro-next" ||
          value.action === "intro-end-round" ||
          value.action === "intro-next-turn"
        ) {
          if (room.phase !== "playing" || !room.intro)
            throw new AppError("CONFLICT", "진행 중인 자기소개 게임이 아니에요.");
          if (value.action === "intro-next-turn")
            advanceIntro(room.intro, null, room.intro.round, room.intro.turn, now.getTime());
          else if (value.action === "intro-next") nextIntroRound(room.intro, now.getTime());
          else endIntroRound(room.intro);
          if (room.intro.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (value.action === "mbti-next" || value.action === "mbti-tally") {
          if (room.phase !== "playing" || !room.mbti)
            throw new AppError("CONFLICT", "진행 중인 MBTI 게임이 아니에요.");
          if (value.action === "mbti-next") nextMbti(room.mbti, now.getTime());
          else tallyMbti(room.mbti);
          changed();
          return;
        }
        if (value.action === "snap-control") {
          if (!room.snapPang || room.phase !== "playing" || room.snapPang.phaseId !== value.phaseId)
            throw new AppError("CONFLICT", "현재 단계에서 진행해주세요.");
          controlSnapPang(room.snapPang, value.command, now.getTime());
          changed();
          return;
        }
        if (value.action === "mafia-control") {
          if (!room.mafia || room.phase !== "playing" || room.mafia.phaseId !== value.phaseId)
            throw new AppError("CONFLICT", "현재 단계에서 진행해주세요.");
          controlMafia(room.mafia, value.command, now.getTime());
          if (room.mafia.stage === "result") room.phase = "finished";
          changed();
          return;
        }
        if (value.action === "creative-control") {
          const state = room.drawing ?? room.clue;
          if (!state || room.phase !== "playing" || state.phaseId !== value.phaseId)
            throw new AppError("CONFLICT", "현재 단계에서 진행해주세요.");
          if (room.drawing) controlDrawing(room.drawing, value.command, now.getTime());
          if (room.clue) controlClue(room.clue, value.command, now.getTime());
          changed();
          return;
        }
        if (value.action === "start") {
          const joined = players.filter((p) => p.status === "admitted");
          if (
            room.phase !== "lobby" ||
            players.some((p) => p.identityHash === who.identityHash && p.status === "waiting") ||
            joined.length < room.minPlayers ||
            joined.some(
              (p) =>
                !p.ready || !p.nickname || now.getTime() - p.lastSeenAt.getTime() >= GAME_LEASE_MS,
            )
          )
            throw new AppError(
              "CONFLICT",
              "최소 인원이 모이고 입장한 참가자 모두 준비되어야 시작할 수 있어요.",
            );
          if (room.snapPang)
            startSnapPang(
              room.snapPang,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.clocktower)
            startClocktower(
              room.clocktower,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.foley)
            startFoley(
              room.foley,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.secretMission)
            startSecretMission(
              room.secretMission,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.witness)
            startWitness(
              room.witness,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.iceBrawl)
            startIceBrawl(
              room.iceBrawl,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.racing)
            startRacing(
              room.racing,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.mafia)
            startMafia(
              room.mafia,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.drawing)
            startDrawing(
              room.drawing,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.clue) {
            const hostSeat = players.find(
              (p) => p.identityHash === who.identityHash && p.status === "admitted",
            );
            room.clue.prepared = room.clue.prepared.map((q) =>
              q.authorId === room.hostId ? { ...q, authorId: hostSeat?.id ?? null } : q,
            );
            startClue(
              room.clue,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          }
          if (room.temperature)
            startTemperature(
              room.temperature,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.toast)
            startToast(
              room.toast,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
            );
          if (room.auction)
            startAuction(
              room.auction,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
            );
          if (room.intro)
            startIntro(
              room.intro,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          if (room.mbti)
            startMbti(
              room.mbti,
              joined.map((p) => ({ id: p.id, nickname: p.nickname! })),
              now.getTime(),
            );
          const creativeRun = room.drawing?.runId ?? room.clue?.runId;
          if (creativeRun)
            await tx
              .update(gameAssets)
              .set({ runId: creativeRun })
              .where(and(eq(gameAssets.roomId, room.id), isNull(gameAssets.runId)));
          room.phase = "playing";
          room.startedAt = now;
        } else if (value.action === "finish") {
          if (room.phase !== "playing")
            throw new AppError("CONFLICT", "진행 중인 라운드가 없어요.");
          if (room.snapPang) abortSnapPang(room.snapPang, now.getTime());
          if (room.clocktower) abortClocktower(room.clocktower, now.getTime());
          if (room.racing) room.racing.stage = "result";
          if (room.witness) endWitness(room.witness, now.getTime());
          if (room.secretMission) abortSecretMission(room.secretMission, now.getTime());
          if (room.foley) abortFoley(room.foley, now.getTime());
          if (room.iceBrawl)
            await finishIceBrawl(room.iceBrawl, now.getTime(), options.readIceRecord, true);
          if (room.mafia) abortMafia(room.mafia, now.getTime());
          if (room.drawing) {
            room.drawing.stage = "aborted";
            room.drawing.endsAt = null;
            room.drawing.finishedAt = now.getTime();
          }
          if (room.clue) {
            room.clue.stage = "aborted";
            room.clue.endsAt = null;
            room.clue.finishedAt = now.getTime();
          }
          if (room.temperature) abortTemperature(room.temperature);
          if (room.toast) abortToast(room.toast);
          if (room.auction) abortAuction(room.auction);
          if (room.intro) room.intro.stage = "aborted";
          if (room.mbti) {
            room.mbti.stage = "aborted";
            room.mbti.endsAt = null;
          }
          room.phase = "finished";
        } else if (value.action === "reset") {
          if (room.phase !== "finished")
            throw new AppError("CONFLICT", "라운드를 종료한 후 다음 게임을 준비해주세요.");
          if (room.snapPang) room.snapPang = newSnapPang(room.snapPang.settings);
          if (room.clocktower) room.clocktower = newClocktower(room.clocktower.settings);
          if (room.racing) room.racing = newRacing();
          if (room.iceBrawl) room.iceBrawl = newIceBrawl();
          if (room.witness) room.witness = newWitness();
          if (room.secretMission) room.secretMission = newSecretMission();
          if (room.foley) room.foley = newFoley(room.foley.filmId);
          if (room.mafia) room.mafia = newMafia(room.mafia.settings);
          if (room.drawing) room.drawing = newDrawing(room.drawing.settings);
          if (room.clue) room.clue = newClue(room.clue.settings);
          if (room.temperature) room.temperature = newTemperature(room.temperature.settings);
          if (room.toast) room.toast = newToast(room.toast.settings);
          if (room.auction) room.auction = newAuction(room.auction.settings);
          if (room.intro) room.intro = newIntro(room.intro.maxRounds);
          if (room.mbti)
            room.mbti = room.mbti.words
              ? newWordGame(room.mbti.words.category, room.mbti.words.mode)
              : newMbti(room.mbti.revealLiar);
          room.phase = "lobby";
          room.startedAt = null;
          room.round++;
          for (const p of players) p.ready = false;
          await tx.update(gamePlayers).set({ ready: false }).where(eq(gamePlayers.roomId, room.id));
        } else if (value.action === "switch-game") {
          if (room.phase !== "finished" && room.phase !== "lobby")
            throw new AppError(
              "CONFLICT",
              "진행 중인 게임을 먼저 종료한 뒤 다른 게임으로 바꿔주세요.",
            );
          const joined = players.filter((p) => p.status === "admitted");
          const hostWaiting = players.some(
            (p) => p.identityHash === who.identityHash && p.status === "waiting",
          );
          const allOnlineWithNicknames = joined.every(
            (p) => !!p.nickname && now.getTime() - p.lastSeenAt.getTime() < GAME_LEASE_MS,
          );
          const compat = evaluateSwitchGameCompatibility(value.gameType, {
            admittedCount: joined.length,
            allOnlineWithNicknames,
            hostWaiting,
          });
          if (!compat.canSwitch)
            throw new AppError(
              "VALIDATION",
              compat.note ?? "현재 입장 인원으로는 이 게임으로 바꿀 수 없어요.",
            );

          const drawingMode = defaultDrawingModeForCount(joined.length);
          const nextMin =
            value.gameType === "drawing"
              ? Math.max(compat.minPlayers, drawingMode === "mix" ? 4 : 2)
              : compat.minPlayers;
          const nextCapacity = Math.min(
            compat.maxPlayers,
            Math.max(room.capacity, joined.length, nextMin),
          );

          room.title = switchGameRoomTitle(value.gameType);
          room.minPlayers = nextMin;
          room.capacity = nextCapacity;
          room.expiresAt = new Date(now.getTime() + GAME_ROOM_TTL_MS);
          room.snapPang = null;
          room.clocktower = null;
          room.racing = null;
          room.iceBrawl = null;
          room.witness = null;
          room.secretMission = null;
          room.foley = null;
          room.mafia = null;
          room.drawing = null;
          room.clue = null;
          room.temperature = null;
          room.toast = null;
          room.auction = null;
          room.intro = null;
          room.mbti = null;

          if (value.gameType === "clocktower") {
            room.clocktower = newClocktower({
              ...SWITCH_GAME_DEFAULTS.clocktower,
              customEntries: [...SWITCH_GAME_DEFAULTS.clocktower.customEntries],
            });
          } else if (value.gameType === "racing") {
            room.racing = newRacing();
          } else if (value.gameType === "ice-brawl") {
            room.iceBrawl = newIceBrawl();
          } else if (value.gameType === "witness") {
            room.witness = newWitness();
          } else if (value.gameType === "secret-mission") {
            room.secretMission = newSecretMission();
          } else if (value.gameType === "foley") {
            room.foley = newFoley(value.foleyFilm);
          } else if (value.gameType === "snap-pang") {
            room.snapPang = newSnapPang({ ...SWITCH_GAME_DEFAULTS.snapPang });
          } else if (value.gameType === "mafia") {
            room.mafia = newMafia({ ...SWITCH_GAME_DEFAULTS.mafia });
          } else if (value.gameType === "drawing") {
            room.drawing = newDrawing({
              mode: drawingMode,
              ...SWITCH_GAME_DEFAULTS.drawing,
            });
          } else if (value.gameType === "clue") {
            room.clue = newClue({ ...SWITCH_GAME_DEFAULTS.clue });
          } else if (value.gameType === "temperature") {
            room.temperature = newTemperature({ ...SWITCH_GAME_DEFAULTS.temperature });
          } else if (value.gameType === "toast") {
            room.toast = newToast({ ...SWITCH_GAME_DEFAULTS.toast });
          } else if (value.gameType === "auction") {
            room.auction = newAuction({
              maxRounds: defaultAuctionRoundsForCount(joined.length),
              initialMoney: SWITCH_GAME_DEFAULTS.auction.initialMoney,
              bidSeconds: SWITCH_GAME_DEFAULTS.auction.bidSeconds,
            });
          } else if (value.gameType === "mbti-intro") {
            room.intro = newIntro(SWITCH_GAME_DEFAULTS.mbtiIntroMaxRounds);
          } else if (value.gameType === "word-liar") {
            room.mbti = newWordGame(
              SWITCH_GAME_DEFAULTS.wordLiar.category,
              SWITCH_GAME_DEFAULTS.wordLiar.mode,
            );
          }

          if (room.phase === "finished") room.round++;

          if (value.startImmediately && compat.canStartImmediately) {
            const roster = joined.map((p) => ({ id: p.id, nickname: p.nickname! }));
            if (room.clocktower) startClocktower(room.clocktower, roster, now.getTime());
            if (room.racing) startRacing(room.racing, roster, now.getTime());
            if (room.iceBrawl) startIceBrawl(room.iceBrawl, roster, now.getTime());
            if (room.witness) startWitness(room.witness, roster, now.getTime());
            if (room.secretMission) startSecretMission(room.secretMission, roster, now.getTime());
            if (room.foley) startFoley(room.foley, roster, now.getTime());
            if (room.snapPang) startSnapPang(room.snapPang, roster, now.getTime());
            if (room.mafia) startMafia(room.mafia, roster, now.getTime());
            if (room.drawing) startDrawing(room.drawing, roster, now.getTime());
            if (room.clue) startClue(room.clue, roster, now.getTime());
            if (room.temperature) startTemperature(room.temperature, roster, now.getTime());
            if (room.toast) startToast(room.toast, roster);
            if (room.auction) startAuction(room.auction, roster);
            if (room.mbti) startMbti(room.mbti, roster, now.getTime());

            const readyIds = joined.map((p) => p.id);
            for (const p of players) p.ready = p.status === "admitted";
            await tx
              .update(gamePlayers)
              .set({ ready: false })
              .where(eq(gamePlayers.roomId, room.id));
            if (readyIds.length > 0) {
              await tx
                .update(gamePlayers)
                .set({ ready: true })
                .where(inArray(gamePlayers.id, readyIds));
            }
            room.phase = "playing";
            room.startedAt = now;
          } else {
            const keepReadyIds: string[] = [];
            for (const p of players) {
              const keepReady =
                value.gameType !== "mbti-intro" &&
                p.status === "admitted" &&
                !!p.nickname &&
                now.getTime() - p.lastSeenAt.getTime() < GAME_LEASE_MS;
              p.ready = keepReady;
              if (keepReady) keepReadyIds.push(p.id);
            }
            await tx
              .update(gamePlayers)
              .set({ ready: false })
              .where(eq(gamePlayers.roomId, room.id));
            if (keepReadyIds.length > 0) {
              await tx
                .update(gamePlayers)
                .set({ ready: true })
                .where(inArray(gamePlayers.id, keepReadyIds));
            }
            room.phase = "lobby";
            room.startedAt = null;
          }
        } else if (value.action === "kick") {
          if (room.phase !== "lobby")
            throw new AppError("CONFLICT", "퇴장은 대기실에서 할 수 있어요.");
          const target = players.find(
            (p) => p.id === value.playerId && ["admitted", "waiting"].includes(p.status),
          );
          if (!target) throw new AppError("NOT_FOUND", "참가자를 찾을 수 없어요.");
          if (target.identityHash === who.identityHash)
            throw new AppError("CONFLICT", "본인 자리는 참가 취소 버튼으로 비울 수 있어요.");
          if (room.intro) delete room.intro.registered[target.id];
          target.status = "kicked";
          target.ready = false;
          await tx
            .update(gamePlayers)
            .set({ status: "kicked", ready: false })
            .where(eq(gamePlayers.id, target.id));
        } else {
          if (room.snapPang && room.phase === "playing")
            abortSnapPang(room.snapPang, now.getTime());
          if (room.clocktower && room.phase === "playing")
            abortClocktower(room.clocktower, now.getTime());
          if (room.racing && room.phase === "playing") room.racing.stage = "result";
          if (room.iceBrawl && room.phase === "playing") room.iceBrawl.stage = "result";
          if (room.witness && room.phase === "playing") endWitness(room.witness, now.getTime());
          if (room.foley && room.phase === "playing") abortFoley(room.foley, now.getTime());
          if (room.secretMission && room.phase === "playing")
            abortSecretMission(room.secretMission, now.getTime());
          if (room.mafia && room.phase === "playing") abortMafia(room.mafia, now.getTime());
          if (room.temperature && room.phase === "playing") abortTemperature(room.temperature);
          if (room.toast && room.phase === "playing") abortToast(room.toast);
          if (room.auction && room.phase === "playing") abortAuction(room.auction);
          room.phase = "closed";
          for (const p of players) {
            if (p.status !== "kicked") p.status = "left";
            p.ready = false;
          }
          await tx
            .update(gamePlayers)
            .set({ status: "left", ready: false })
            .where(
              and(
                eq(gamePlayers.roomId, room.id),
                inArray(gamePlayers.status, ["waiting", "admitted"]),
              ),
            );
        }
        changed();
      });
    },
  };
}
