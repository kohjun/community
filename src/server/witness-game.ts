import { randomInt, randomUUID } from "node:crypto";
import {
  WITNESS_ANSWER_SECONDS,
  WITNESS_OBSERVE_SECONDS,
  WITNESS_PER_ROUND,
  WITNESS_READY_SECONDS,
  WITNESS_REVEAL_SECONDS,
  WITNESS_ROUNDS,
  WITNESS_TOTAL,
  rankWitness,
  type WitnessCase,
  type WitnessSceneData,
  type WitnessState,
  type WitnessView,
} from "../domain/witness";
import { AppError } from "./errors";

const locations = {
  store: { title: "편의점", item: "우유팩", unit: "개" },
  beach: { title: "해수욕장", item: "비치볼", unit: "개" },
  park: { title: "공원", item: "꽃", unit: "송이" },
  station: { title: "기차역", item: "여행 가방", unit: "개" },
} as const;
const colors = { red: "빨간색", blue: "파란색", yellow: "노란색", green: "초록색" };
const things = { phone: "휴대폰", drink: "음료 컵", book: "펼친 책", umbrella: "우산" };
const animals = { dog: "강아지", cat: "고양이", rabbit: "토끼", chick: "병아리" };
const sky = { sun: "해", cloud: "구름", moon: "달", rain: "비구름" };
const sides = { left: "왼쪽", right: "오른쪽" };

function keys<T extends object>(obj: T) {
  return Object.keys(obj) as (keyof T)[];
}
function shuffle<T>(items: readonly T[]) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  return shuffled;
}
function pick<T>(items: readonly T[]) {
  return items[randomInt(items.length)]!;
}
function question(prompt: string, correct: string, candidates: string[]) {
  const others = shuffle(candidates.filter((c) => c !== correct)).slice(0, 3);
  const options = shuffle([...others, correct]);
  return { prompt, options, answer: options.indexOf(correct) };
}
function describe(scene: WitnessSceneData) {
  const place = locations[scene.theme];
  return `${place.title}. 하늘에는 ${sky[scene.weather]}. ${colors[scene.hat]} 모자와 ${colors[scene.shirt]} 상의를 입은 사람이 들고 있는 물건은 ${things[scene.held]}. 화면 ${sides[scene.side]}에는 ${animals[scene.animal]}. 표지판 숫자 ${scene.number}. ${place.item} ${scene.count}${place.unit}.`;
}

// Vary both the artwork and the evidence asked about. Pick one question
// per detail group per scene, and use each prompt type once per match.
export function createWitnessCases(): WitnessCase[] {
  const people = shuffle(["hat", "shirt", "held"] as const);
  const places = shuffle(["number", "count", "weather"] as const);
  const details = shuffle(["animal", "animalSide", "outfit"] as const);
  // Pair the combined outfit question with the hand-held object so an
  // earlier question about a clothing color can't give away the answer.
  const outfitAt = details.indexOf("outfit"),
    heldAt = people.indexOf("held");
  [people[outfitAt], people[heldAt]] = [people[heldAt]!, people[outfitAt]!];
  return shuffle(keys(locations))
    .slice(0, WITNESS_ROUNDS)
    .map((theme, i) => {
      const [hat, shirt] = shuffle(keys(colors));
      const scene: WitnessSceneData = {
        theme,
        hat: hat!,
        shirt: shirt!,
        number: randomInt(10, 100),
        count: randomInt(2, 6),
        held: pick(keys(things)),
        animal: pick(keys(animals)),
        weather: pick(keys(sky)),
        side: pick(keys(sides)),
      };
      const { item, unit } = locations[theme];
      const outfit = (cap: string, top: string) => cap + " · " + top;
      const pair = (position: string, animal: string) => position + " " + animal;
      const options = {
        hat: () =>
          question("인물이 쓴 모자는 무슨 색이었나요?", colors[scene.hat], Object.values(colors)),
        shirt: () =>
          question("인물의 상의는 무슨 색이었나요?", colors[scene.shirt], Object.values(colors)),
        held: () =>
          question(
            "인물이 손에 든 물건은 무엇이었나요?",
            things[scene.held],
            Object.values(things),
          ),
        number: () =>
          question(
            "표지판에 적힌 숫자는 무엇이었나요?",
            String(scene.number),
            Array.from({ length: 90 }, (_, j) => String(j + 10)),
          ),
        count: () =>
          question(
            `장면 속 ${item} 수를 기억하나요?`,
            scene.count + unit,
            [2, 3, 4, 5].map((n) => n + unit),
          ),
        weather: () =>
          question("하늘에 표시된 것은 무엇이었나요?", sky[scene.weather], Object.values(sky)),
        animal: () =>
          question(
            "장면에 등장한 동물은 무엇이었나요?",
            animals[scene.animal],
            Object.values(animals),
          ),
        animalSide: () => {
          const other = pick(keys(animals).filter((a) => a !== scene.animal));
          return question(
            "화면 기준으로 동물과 위치가 모두 맞는 것은?",
            pair(sides[scene.side], animals[scene.animal]),
            Object.values(sides).flatMap((s) => [
              pair(s, animals[scene.animal]),
              pair(s, animals[other]),
            ]),
          );
        },
        outfit: () =>
          question(
            "모자와 상의 색깔을 순서대로 고르세요.",
            outfit(colors[scene.hat], colors[scene.shirt]),
            Object.values(colors).flatMap((c) =>
              Object.values(colors)
                .filter((t) => t !== c)
                .map((t) => outfit(c, t)),
            ),
          ),
      };
      const selected = [people[i]!, places[i]!, details[i]!];
      return { scene, questions: shuffle(selected).map((key) => options[key]()) };
    });
}

export function newWitness(): WitnessState {
  return {
    runId: randomUUID(),
    stage: "lobby",
    round: 0,
    turn: 0,
    startsAt: 0,
    endsAt: null,
    roster: [],
    cases: [],
    submissions: {},
    review: [],
  };
}

export function startWitness(
  state: WitnessState,
  players: { id: string; nickname: string }[],
  now: number,
) {
  state.roster = players.map(({ id, nickname }) => ({ id, nickname, correct: 0, timeMs: 0 }));
  state.cases = createWitnessCases();
  state.turn = state.round = 1;
  setStage(state, "ready", now, WITNESS_READY_SECONDS);
}

function setStage(state: WitnessState, stage: WitnessState["stage"], at: number, seconds: number) {
  state.stage = stage;
  state.startsAt = at;
  state.endsAt = seconds ? at + seconds * 1000 : null;
}

function current(state: WitnessState) {
  return state.cases[state.round - 1]!.questions[(state.turn - 1) % WITNESS_PER_ROUND]!;
}

export function answerWitness(
  state: WitnessState,
  id: string,
  input: { runId: string; turn: number; choice: number },
  now: number,
) {
  if (
    input.runId !== state.runId ||
    input.turn !== state.turn ||
    state.stage !== "question" ||
    !state.endsAt ||
    now >= state.endsAt ||
    now < state.startsAt
  )
    throw new AppError("CONFLICT", "지금 답할 수 있는 문제가 아니에요.");
  if (!state.roster.some((p) => p.id === id))
    throw new AppError("FORBIDDEN", "이번 게임 참가자만 답할 수 있어요.");
  const previous = state.submissions[id];
  if (previous) {
    if (previous.choice === input.choice) return false;
    throw new AppError("CONFLICT", "이미 답을 제출했어요.");
  }
  state.submissions[id] = { choice: input.choice, timeMs: now - state.startsAt };
  return true;
}

function score(state: WitnessState) {
  const q = current(state);
  let correct = 0;
  for (const p of state.roster) {
    const entry = state.submissions[p.id];
    if (entry?.choice !== q.answer) continue;
    correct++;
    p.correct++;
    p.timeMs += entry.timeMs;
  }
  state.review.push({
    prompt: q.prompt,
    answer: q.options[q.answer]!,
    correct,
    round: state.round,
  });
}

export function endWitness(state: WitnessState, now: number, interrupted = true) {
  if (interrupted) state.interrupted = true;
  state.cases = [];
  state.submissions = {};
  setStage(state, "result", now, 0);
}

// Drive the timeline from server deadlines so refreshes and sleeping phones
// cannot repeat a scene, extend an answer window, or settle a question twice.
export function tickWitness(state: WitnessState, now: number) {
  let changed = false;
  while (state.endsAt !== null && now >= state.endsAt) {
    const next = state.endsAt;
    changed = true;
    switch (state.stage) {
      case "ready":
        setStage(state, "observe", next, WITNESS_OBSERVE_SECONDS);
        break;
      case "observe":
        setStage(state, "question", next, WITNESS_ANSWER_SECONDS);
        break;
      case "question":
        score(state);
        setStage(state, "reveal", next, WITNESS_REVEAL_SECONDS);
        break;
      case "reveal":
        state.submissions = {};
        if (state.turn === WITNESS_TOTAL) {
          endWitness(state, next, false);
          break;
        }
        state.turn++;
        if ((state.turn - 1) % WITNESS_PER_ROUND === 0) {
          state.round++;
          setStage(state, "ready", next, WITNESS_READY_SECONDS);
        } else setStage(state, "question", next, WITNESS_ANSWER_SECONDS);
        break;
      default:
        return false;
    }
  }
  return changed;
}

export function witnessView(
  state: WitnessState,
  playerId: string | null,
  now: number,
): WitnessView {
  const { stage, runId, round, turn, startsAt, endsAt } = state;
  const source = state.cases[round - 1]?.scene;
  const scene = stage === "observe" ? source! : null;
  const q = stage === "question" || stage === "reveal" ? current(state) : null;
  const counts = stage === "reveal" ? [0, 0, 0, 0] : null;
  if (counts) for (const entry of Object.values(state.submissions)) counts[entry.choice]!++;
  return {
    runId,
    stage,
    round,
    turn,
    startsAt,
    endsAt,
    serverNow: now,
    interrupted: !!state.interrupted,
    title: source ? locations[source.theme].title : "",
    scene,
    description: scene ? describe(scene) : null,
    question: q ? { prompt: q.prompt, options: q.options } : null,
    answer: stage === "reveal" ? q!.answer : null,
    counts,
    myChoice: playerId ? (state.submissions[playerId]?.choice ?? null) : null,
    submitted: Object.keys(state.submissions).length,
    standings: rankWitness(state.roster),
    review: stage === "result" ? state.review : [],
  };
}
