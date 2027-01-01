import { randomInt, randomUUID } from "node:crypto";
import {
  SECRET_CONFIRM_SECONDS,
  SECRET_DURATION_SECONDS,
  SECRET_MAX,
  SECRET_MIN,
  SECRET_PER_PLAYER,
  type SecretMissionAction,
  type SecretMissionState,
  type SecretMissionView,
} from "../domain/secret-mission";
import { AppError } from "./errors";

// Give everyone one reaction, one conversation topic and one shared activity.
// Keep the decks on the server so the client only receives its own assignments.
const decks = [
  [
    "내 이야기를 듣던 상대에게 “그 얘기 좀 더 해봐”라는 말 듣기",
    "내 제안에 “그거 좋다”라는 대답 듣기",
    "취향을 이야기하다가 상대에게 “나도 그래”라는 말 듣기",
    "뜻밖의 사실을 들려주고 “진짜?”라는 반응 듣기",
    "추억을 꺼내서 상대에게 “그때 생각난다”라는 말 듣기",
    "재밌었던 장소를 이야기해 “거기가 어디야?”라는 질문 받기",
    "색다른 취미를 소개해 “어떻게 하는 거야?”라는 질문 받기",
    "맛을 묘사해서 상대에게 “먹어 보고 싶다”라는 말 듣기",
    "내가 낸 수수께끼에 상대가 힌트를 달라고 하기",
    "생소한 표현을 써서 상대가 그 뜻을 물어보기",
    "이야기를 끝내기 전에 상대가 결말을 예상해서 말하기",
    "내가 소개한 작품의 제목을 상대가 다시 물어보기",
    "상대가 먼저 내 게임 닉네임을 불러 대화 시작하기",
    "내가 설명하던 물건의 이름을 상대가 먼저 맞히기",
    "내 질문에 답한 상대가 “너는?” 하고 되묻기",
    "생활 꿀팁을 알려 주고 “처음 알았어”라는 말 듣기",
    "내가 추천한 음식 조합에 “그게 어울려?”라는 반응 듣기",
    "경험담을 들려주고 상대에게 “나도 해 보고 싶다”라는 말 듣기",
    "내가 한 농담을 상대가 다른 사람에게 전하기",
    "둘 중 하나를 고르는 질문에 “둘 다”라는 대답 듣기",
    "내가 좋아하는 것에 대해 상대가 이유를 물어보기",
    "상대가 내 이야기의 주인공이 누구인지 물어보기",
  ],
  [
    "상대에게 다음 모임에서 해 볼 활동 하나 추천받기",
    "상대가 좋아하는 아이스크림 맛 두 가지 듣기",
    "비 오는 날 어울리는 노래를 상대에게 추천받기",
    "상대에게 딱 하루만 가져 보고 싶은 초능력과 그 이유 듣기",
    "상대가 좋아하는 계절에 꼭 하는 일 알아내기",
    "같이 가 보고 싶은 여행지와 거기서 할 일을 상대에게 듣기",
    "상대에게 어릴 때 즐겨 하던 놀이의 규칙 듣기",
    "상대가 좋아하는 동물과 그 동물의 매력 하나 듣기",
    "상대에게 주말에 보기 좋은 예능 프로그램 추천받기",
    "상대가 새로 배우고 싶은 악기 이름 듣기",
    "상대가 생각하는 최고의 라면 추가 재료 알아내기",
    "상대에게 단 하루 살아 보고 싶은 영화 속 세계 듣기",
    "상대가 가상의 카페를 연다면 어떤 메뉴를 팔지 듣기",
    "상대가 무인도에 가져갈 물건 세 가지 듣기",
    "상대에게 산책할 때 눈여겨보는 것 하나 듣기",
    "상대가 편의점에서 자주 찾는 간식 알아내기",
    "상대가 다시 보고 싶다고 생각하는 명장면 설명 듣기",
    "같이 응원해 보고 싶은 스포츠 종목을 상대에게 듣기",
    "상대가 생각하는 가장 멋진 탈것과 그 이유 듣기",
    "상대에게 잠깐의 쉬는 시간을 즐기는 방법 하나 배우기",
    "하루가 한 시간 늘어난다면 상대가 뭘 하고 싶은지 듣기",
    "상대가 상상하는 미래의 발명품 하나 설명 듣기",
  ],
  [
    "상대가 먼저 가위바위보를 제안하기",
    "상대와 동시에 같은 단어 말하기",
    "내 농담에 상대가 웃으면서 손뼉 치기",
    "상대와 함께 오늘 모임의 별명 짓기",
    "상대가 나에게 엄지를 세워 보이기",
    "상대가 이야기 속 물건의 크기를 두 손으로 보여 주기",
    "동물 이야기를 하다가 상대가 울음소리 흉내 내기",
    "내 말을 들으며 상대가 두 번 연속 고개 끄덕이기",
    "상대가 설명하면서 허공에 모양 그리기",
    "상대가 먼저 내게 퀴즈를 내기",
    "상대와 번갈아 가며 과일 이름 세 개씩 말하기",
    "상대가 내 질문에 손가락으로 숫자 보여 주기",
    "내 이야기에 어울리는 효과음을 상대가 입으로 내기",
    "상대와 동시에 같은 방향 가리키기",
    "내가 제시한 세 가지 간식에 상대가 순위 매기기",
    "상대가 내 말에 숨어 있는 말장난을 찾아 설명하기",
    "상대와 끝말잇기를 두 번씩 주고받기",
    "상대와 한 문장씩 이어서 짧은 이야기 만들기",
    "상대가 주변에서 같은 색 물건 두 개 찾아 주기",
    "상대와 음식 이름으로 이행시 한 줄씩 짓기",
    "의견이 갈렸을 때 상대가 먼저 투표를 제안하기",
    "상대가 나와 이야기하다가 다른 사람의 의견도 물어보기",
  ],
] as const;

function shuffle(words: readonly string[]) {
  const items = [...words];
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

export function newSecretMission(): SecretMissionState {
  return {
    runId: randomUUID(),
    stage: "lobby",
    startsAt: 0,
    endsAt: null,
    interrupted: false,
    players: [],
    missions: [],
  };
}

export function startSecretMission(
  state: SecretMissionState,
  players: SecretMissionState["players"],
  now: number,
) {
  if (state.stage !== "lobby") throw new AppError("CONFLICT", "대기실에서 시작해주세요.");
  if (
    players.length < SECRET_MIN ||
    players.length > SECRET_MAX ||
    new Set(players.map((p) => p.id)).size !== players.length ||
    players.some((p) => !p.id || !p.nickname.trim())
  )
    throw new AppError("VALIDATION", "닉네임을 정한 참가자 4~20명이 필요해요.");
  const piles = decks.map(shuffle);
  state.players = players.map(({ id, nickname }) => ({ id, nickname }));
  state.missions = players.flatMap(({ id }, seat) =>
    piles.map((pile, index) => ({ playerId: id, index, text: pile[seat]!, claim: null })),
  );
  state.stage = "playing";
  state.startsAt = now;
  state.endsAt = now + SECRET_DURATION_SECONDS * 1000;
}

function finish(state: SecretMissionState) {
  state.stage = "result";
  state.endsAt = null;
}

function beginReview(state: SecretMissionState, at: number) {
  if (!state.missions.some((m) => m.claim)) return finish(state);
  state.stage = "confirm";
  state.endsAt = at + SECRET_CONFIRM_SECONDS * 1000;
}

export function tickSecretMission(state: SecretMissionState, now: number): boolean {
  if (state.endsAt === null || now < state.endsAt) return false;
  // A sleeping room keeps the original deadline for both phases.
  if (state.stage === "playing") beginReview(state, state.endsAt);
  if (state.stage === "confirm" && state.endsAt !== null && now >= state.endsAt) finish(state);
  return true;
}

export function beginMissionReview(state: SecretMissionState, now: number) {
  if (state.stage !== "playing" || now < state.startsAt)
    throw new AppError("CONFLICT", "미션 진행 중에만 확인을 시작할 수 있어요.");
  if (!tickSecretMission(state, now)) beginReview(state, now);
}

export function abortSecretMission(state: SecretMissionState, now: number) {
  tickSecretMission(state, now);
  if (state.stage !== "playing" && state.stage !== "confirm") return;
  state.interrupted = true;
  state.missions = [];
  finish(state);
}

export function actSecretMission(
  state: SecretMissionState,
  id: string,
  input: SecretMissionAction,
  now: number,
): boolean {
  if (
    input.runId !== state.runId ||
    state.endsAt === null ||
    now >= state.endsAt ||
    now < state.startsAt
  )
    throw new AppError("CONFLICT", "지금은 이 미션에 참여할 수 없어요.");
  if (!state.players.some((p) => p.id === id))
    throw new AppError("FORBIDDEN", "이번 게임 참가자만 참여할 수 있어요.");
  if (!Number.isInteger(input.index) || input.index < 0 || input.index >= SECRET_PER_PLAYER)
    throw new AppError("VALIDATION", "미션을 다시 선택해주세요.");
  if (input.action === "mission-claim") {
    if (state.stage !== "playing") throw new AppError("CONFLICT", "미션 기록이 끝났어요.");
    const mission = state.missions.find((m) => m.playerId === id && m.index === input.index)!;
    if (input.targetId === null) {
      if (!mission.claim) return false;
      mission.claim = null;
      return true;
    }
    if (input.targetId === id || !state.players.some((p) => p.id === input.targetId))
      throw new AppError("VALIDATION", "함께한 다른 참가자를 선택해주세요.");
    if (mission.claim?.targetId === input.targetId) return false;
    if (mission.claim) throw new AppError("CONFLICT", "기존 기록을 먼저 취소해주세요.");
    mission.claim = { targetId: input.targetId, at: now, decision: null };
    if (state.missions.every((m) => m.claim)) beginReview(state, now);
    return true;
  }
  if (state.stage !== "confirm" || now < state.endsAt - SECRET_CONFIRM_SECONDS * 1000)
    throw new AppError("CONFLICT", "지금은 미션 확인 시간이 아니에요.");
  const claim = state.missions.find(
    (m) => m.playerId === input.playerId && m.index === input.index,
  )?.claim;
  if (!claim || claim.targetId !== id)
    throw new AppError("FORBIDDEN", "나에게 온 기록만 확인할 수 있어요.");
  if (claim.decision === input.accept) return false;
  if (claim.decision !== null) throw new AppError("CONFLICT", "이미 확인한 기록이에요.");
  claim.decision = input.accept;
  if (!state.missions.some((m) => m.claim?.decision === null)) finish(state);
  return true;
}

export function secretMissionView(
  state: SecretMissionState,
  playerId: string | null,
  now: number,
): SecretMissionView {
  const { runId, stage, startsAt, endsAt, interrupted, players } = state;
  const names = new Map(players.map((p) => [p.id, p.nickname]));
  const scores = new Map<string, number>();
  const view: SecretMissionView = {
    runId,
    stage,
    startsAt,
    endsAt,
    interrupted,
    serverNow: now,
    players: players.map((p) => ({ ...p })),
    mine: [],
    incoming: [],
    pending: 0,
    standings: [],
    timeline: [],
  };
  for (const mission of state.missions) {
    const { playerId: owner, index, text, claim } = mission;
    if (owner === playerId)
      view.mine.push({
        index,
        text,
        targetId: claim?.targetId ?? null,
        decision: stage === "result" ? (claim?.decision ?? null) : null,
      });
    if (!claim) continue;
    const { targetId, at, decision } = claim;
    if (stage === "confirm") {
      if (decision === null) view.pending++;
      if (targetId === playerId)
        view.incoming.push({
          playerId: owner,
          nickname: names.get(owner)!,
          index,
          text,
          at,
          decision,
        });
    }
    if (stage === "result" && decision === true && !interrupted) {
      scores.set(owner, (scores.get(owner) ?? 0) + 1);
      view.timeline.push({ at, nickname: names.get(owner)!, target: names.get(targetId)!, text });
    }
  }
  view.incoming.sort((a, b) => a.at - b.at);
  if (stage === "result" && !interrupted) {
    view.timeline.sort((a, b) => a.at - b.at);
    view.standings = players
      .map((p) => ({ ...p, score: scores.get(p.id) ?? 0, rank: 0 }))
      .sort((a, b) => b.score - a.score);
    view.standings.forEach((row, i, rows) => {
      const prev = rows[i - 1];
      row.rank = prev?.score === row.score ? prev.rank : i + 1;
    });
  }
  return view;
}
