import { RACE_COUNTDOWN_SECONDS } from "./racing-game";
import { ICE_DURATION_MS } from "./ice-brawl";
import { FOLEY_AWARDS, FOLEY_FILM_MS, FOLEY_MAX, FOLEY_MIN, FOLEY_RECORD_SECONDS } from "./foley";
import {
  SECRET_CONFIRM_SECONDS,
  SECRET_DURATION_SECONDS,
  SECRET_MAX,
  SECRET_MIN,
  SECRET_PER_PLAYER,
} from "./secret-mission";
import {
  WITNESS_ANSWER_SECONDS,
  WITNESS_OBSERVE_SECONDS,
  WITNESS_PER_ROUND,
  WITNESS_ROUNDS,
  WITNESS_TOTAL,
} from "./witness";

export type CatalogGameId =
  | "clocktower"
  | "foley"
  | "secret-mission"
  | "witness"
  | "ice-brawl"
  | "racing"
  | "snap-pang"
  | "mafia"
  | "mbti-intro"
  | "auction"
  | "word-liar"
  | "lobby"
  | "toast"
  | "temperature"
  | "drawing"
  | "clue";
export const GAME_GENRES = [
  "전체",
  "추첨, 룰렛",
  "관찰, 기억",
  "액션, 대전",
  "레이싱",
  "카메라, 3D 파티",
  "아이스브레이킹",
  "심리, 추리",
  "경매, 전략",
  "그림, 창작",
  "거리뷰, 추리",
  "자유 진행",
] as const;
export type GameGenre = (typeof GAME_GENRES)[number];
export function readGameCatalog(params: URLSearchParams) {
  return {
    query: params.get("q") ?? "",
    genre: GAME_GENRES.find((item) => item === params.get("genre")) ?? "전체",
    savedOnly: params.get("saved") === "1",
    fromTown: params.get("from") === "town",
    game: GAME_CATALOG.find(({ id }) => id === params.get("game"))?.id,
  };
}
export type GameCatalogLocation = ReturnType<typeof readGameCatalog>;
export type GameFilters = Pick<GameCatalogLocation, "query" | "genre" | "savedOnly">;

export function writeGameFilters(params: URLSearchParams, filters: GameFilters) {
  const { query, genre, savedOnly } = filters;
  if (query) params.set("q", query);
  else params.delete("q");
  if (genre !== "전체") params.set("genre", genre);
  else params.delete("genre");
  if (savedOnly) params.set("saved", "1");
  else params.delete("saved");
}

export type CatalogGame = {
  id: CatalogGameId;
  title: string;
  roomTitle: string;
  genre: Exclude<GameGenre, "전체">;
  summary: string;
  players: string;
  format: string;
  tags: readonly string[];
  highlights: readonly string[];
};
export const CLOCKTOWER_TITLE = "시계탑 드롭";
export const RACING_TITLE = "코스트 러시";
export const ICE_BRAWL_TITLE = "빙판 대난투";
export const WITNESS_TITLE = "목격자는 10초";
export const SECRET_MISSION_TITLE = "몰래 미션";
export const FOLEY_TITLE = "효과음 제작소";

// Public, static discovery metadata. Game rules and secret round data stay on the server.
export const GAME_CATALOG: readonly CatalogGame[] = [
  {
    id: "clocktower",
    title: CLOCKTOWER_TITLE,
    roomTitle: CLOCKTOWER_TITLE,
    genre: "추첨, 룰렛",
    summary: "톱니바퀴와 시소를 지나 구슬의 도착 순서로 당첨자를 뽑아요.",
    players: "게임방 2~30명, 추첨 항목 최대 100개",
    format: "코스 3개, 당첨 인원과 순위 선택",
    tags: ["구슬 경주", "룰렛, 벌칙", "비로그인 즉시"],
    highlights: [
      "이름, 메뉴, 벌칙 등을 구슬에 적어 넣어요.",
      "먼저 도착한 순서나 늦게 도착한 순서로 뽑을 수 있어요.",
      "QR 코드로 참가하면 각자 휴대폰에서 같은 경주를 봐요.",
    ],
  },
  {
    id: "foley",
    title: FOLEY_TITLE,
    roomTitle: FOLEY_TITLE,
    genre: "그림, 창작",
    summary: "무성 애니메이션에 각자 녹음한 소리를 입히고 함께 상영해요.",
    players: `${FOLEY_MIN}~${FOLEY_MAX}명, 각자 휴대폰 마이크로 녹음`,
    format: `녹음 최대 ${FOLEY_RECORD_SECONDS / 60}분, ${FOLEY_FILM_MS / 1000}초 상영, ${FOLEY_AWARDS.length}개 부문 시상`,
    tags: ["녹음", "애니메이션", "투표"],
    highlights: [
      "한 사람당 효과음 1~3개를 맡아요. 제출하기 전까지 들어 보고 다시 녹음할 수 있어요.",
      "방장이 편의점, 우주, 유령의 성, 바닷속 중 한 편을 고르면 다 같이 소리를 입혀 상영해요.",
      "친구들과 부문별로 투표해요. 공유 카드에는 수상자만 담고 녹음은 게임방에서만 들어요.",
    ],
  },
  {
    id: "secret-mission",
    title: SECRET_MISSION_TITLE,
    roomTitle: SECRET_MISSION_TITLE,
    genre: "아이스브레이킹",
    summary: "식사와 대화를 이어가며 나만 아는 미션을 몰래 완수해요.",
    players: `${SECRET_MIN}~${SECRET_MAX}명, 같은 자리에서 각자 휴대폰으로 참가`,
    format: `한 명당 미션 ${SECRET_PER_PLAYER}개, 도전 ${SECRET_DURATION_SECONDS / 60}분, 확인 ${SECRET_CONFIRM_SECONDS / 60}분`,
    tags: ["비밀 미션", "대화", "모임"],
    highlights: [
      `서로 겹치지 않는 비밀 미션을 ${SECRET_PER_PLAYER}개씩 받아요. 다른 사람에게 화면을 보여주지 마세요.`,
      "원하는 말이나 행동을 자연스럽게 이끌어 내면 그 사람의 닉네임을 골라 기록해요.",
      "상대가 인정하면 미션당 1점을 받아요. 끝나면 성공한 미션을 시간순으로 볼 수 있어요.",
    ],
  },
  {
    id: "witness",
    title: WITNESS_TITLE,
    roomTitle: WITNESS_TITLE,
    genre: "관찰, 기억",
    summary: `같은 장면을 ${WITNESS_OBSERVE_SECONDS}초 동안 보고 그림이 사라지면 기억력 퀴즈에 도전해요.`,
    players: "2~30명, 각자 휴대폰으로 참가",
    format: `장면 ${WITNESS_ROUNDS}개, 총 ${WITNESS_TOTAL}문제, 약 2분`,
    tags: ["기억력", "관찰력", "실시간 퀴즈"],
    highlights: [
      `모두 같은 장면을 ${WITNESS_OBSERVE_SECONDS}초 동안 봐요. 물건의 위치, 색깔, 개수를 기억하세요.`,
      `장면이 사라지면 ${WITNESS_PER_ROUND}문제가 차례로 나와요. 매번 ${WITNESS_ANSWER_SECONDS}초 안에 보기 4개 중 하나를 골라요.`,
      "정답이 많은 사람이 우승해요. 동점이면 맞힌 문제에 쓴 시간을 더해 짧은 사람이 앞서요.",
    ],
  },
  {
    id: "ice-brawl",
    title: ICE_BRAWL_TITLE,
    roomTitle: ICE_BRAWL_TITLE,
    genre: "액션, 대전",
    summary: "좁아지는 빙판에서 상대를 밀어 물에 빠뜨려요.",
    players: "2~12명, 각자 휴대폰으로 참가",
    format: `가로 화면, ${ICE_DURATION_MS / 60000}분 개인전, 점수 순위`,
    tags: ["실시간", "3D 액션", "밀어내기"],
    highlights: [
      "휴대폰을 가로로 들고 조이스틱으로 움직여요. 상대가 가장자리에 있을 때 돌진해 보세요.",
      "바나나 껍질과 굴러오는 눈덩이는 피하고, 자석을 잡아 주변 상대를 끌어당겨요.",
      "상대를 물에 빠뜨릴 때마다 1점을 받아요. 물에 빠져도 잠시 뒤 빙판으로 돌아와요.",
    ],
  },
  {
    id: "racing",
    title: RACING_TITLE,
    roomTitle: RACING_TITLE,
    genre: "레이싱",
    summary: "친구들과 동시에 출발해 각자 휴대폰으로 1.5km 해안도로를 달려요.",
    players: "2~12명, 각자 휴대폰으로 참가",
    format: "가로 화면, 1인칭과 3인칭, 완주 기록 순위",
    tags: ["자동차", "가로 모드", "기록 경쟁"],
    highlights: [
      `휴대폰을 가로로 돌려요. 출발선에 한 줄에 최대 3대씩 서서 ${RACE_COUNTDOWN_SECONDS}초 카운트다운 후 함께 출발해요.`,
      "좌우 버튼이나 방향키, A, D 키로 운전해요. 시점 버튼이나 C 키로 1인칭과 3인칭을 전환해요.",
      "같은 코스를 가장 빨리 완주한 사람이 1위예요. 기록이 같으면 공동 순위예요.",
    ],
  },
  {
    id: "snap-pang",
    title: "스냅 팡 3D",
    roomTitle: "스냅 팡 3D",
    genre: "카메라, 3D 파티",
    summary: "카메라로 색이나 물건을 찾고 웃음 참기에 도전해요.",
    players: "2~12명",
    format: "색깔, 물건, 표정, 랜덤 모드",
    tags: ["3D 물리", "카메라", "오프라인 파티"],
    highlights: [
      "알림에 나온 색과 같은 물건을 찾아 찍어요.",
      "물건 찾기는 컵, 병, 휴대폰 같은 물건을 카메라에 비춰요.",
      "웃음 참기에서는 웃으면 폭탄이 터져요. 표정 릴레이에서는 나온 표정을 순서대로 따라 해요.",
    ],
  },
  {
    id: "mafia",
    title: "자동 사회자 마피아",
    roomTitle: "자동 사회자 마피아",
    genre: "심리, 추리",
    summary: "낮에는 토론하고 밤에는 각자의 역할을 수행해요.",
    players: "4~20명",
    format: "밤, 낮, 변론, 찬반 투표 자동 진행",
    tags: ["자동 사회자", "심리전", "광대 모드"],
    highlights: [
      "역할을 자동으로 나누고 투표 결과를 집계해요.",
      "6명부터 광대 역할을 추가할 수 있어요.",
      "시민도 밤에 확인 버튼을 눌러 정체를 숨겨요.",
    ],
  },
  {
    id: "drawing",
    title: "낙서톡",
    roomTitle: "낙서톡",
    genre: "그림, 창작",
    summary: "그림을 보고 제시어를 맞히거나 다음 사람에게 전달해요.",
    players: "2~12명, 방식마다 최소 인원이 달라요",
    format: "그림 맞히기, 전달 + 맞히기, 전달 놀이",
    tags: ["그림", "실시간", "전달"],
    highlights: [
      "그림 맞히기는 한 명이 그리고 나머지가 정답을 맞혀요.",
      "전달 후 맞히기에서는 문장과 그림을 번갈아 전달하고 마지막 문장을 맞혀요.",
      "그림 전달 놀이에서는 점수 없이 이야기가 바뀌는 과정을 보고 투표해요.",
    ],
  },
  {
    id: "clue",
    title: "단서각",
    roomTitle: "단서각",
    genre: "거리뷰, 추리",
    summary: "실제 거리뷰 한 장면으로 여기가 어디인지 맞혀요.",
    players: "2~12명",
    format: "거리뷰 퀴즈, 위치 찾기, 줌 아웃, 우리 사진",
    tags: ["거리뷰", "지도", "추리"],
    highlights: [
      "네이버 거리뷰를 끌어서 주변을 둘러봐요.",
      "보기에서 고르거나 지도에 핀을 꽂아 위치를 맞혀요.",
      "우리 사진 모드에서는 친구가 찍은 곳과 사진 주인을 함께 맞혀요.",
    ],
  },
  {
    id: "temperature",
    title: "마음의 온도",
    roomTitle: "마음의 온도",
    genre: "심리, 추리",
    summary: "같은 상황을 보는 서로의 기준을 0부터 100까지 추리해요.",
    players: "3~30명",
    format: "숫자 맞히기, 순서 맞히기",
    tags: ["대화", "눈치", "순서 추리"],
    highlights: [
      "숫자 맞히기에서는 한 명이 상황을 말하면 나머지가 그 상황에 맞는 숫자를 맞혀요.",
      "순서 맞히기에서는 모두 상황을 쓰고 낮은 숫자부터 줄을 세워요.",
      "정답과 가장 가까운 사람이 1점을 받아요.",
    ],
  },
  {
    id: "toast",
    title: "건배의 눈치",
    roomTitle: "건배의 눈치",
    genre: "아이스브레이킹",
    summary: "나를 포함해 몇 명이 건배할까요? 서로의 생각을 읽어봐요.",
    players: "3~30명",
    format: "기본, 심화 2가지 모드",
    tags: ["질문", "눈치", "비공개 선택"],
    highlights: [
      "차례로 질문자가 되어 직접 쓰거나 추천 질문을 골라요.",
      "기본은 건배 인원 예측, 심화는 목표 인원에 맞는 질문 만들기예요.",
      "건배한 사람 수만 공개해요. 질문자가 맞히면 1점을 받아요.",
    ],
  },
  {
    id: "mbti-intro",
    title: "MBTI 자기소개 게임",
    roomTitle: "MBTI 자기소개 게임",
    genre: "아이스브레이킹",
    summary: "이야기를 듣고, 서로의 MBTI를 맞혀보세요.",
    players: "3~30명",
    format: "1~10라운드",
    tags: ["자기소개", "대화", "탈락 없음"],
    highlights: [
      "같은 상황에 어떻게 행동할지 차례로 소개해요.",
      "다른 사람들의 MBTI를 추리하고, 맞힌 개수로 힌트를 얻어요.",
      "전원을 먼저 맞히거나 마지막 라운드가 끝나면 모두 공개해요.",
    ],
  },
  {
    id: "auction",
    title: "수상한 경매장",
    roomTitle: "수상한 경매장",
    genre: "경매, 전략",
    summary: "물건의 가치를 추리해 경매에 참여해요.",
    players: "3~30명",
    format: "실시간 공개 입찰",
    tags: ["설득", "게임 머니", "전략"],
    highlights: [
      "돌아가며 판매자가 되어 물건을 소개해요.",
      "구매자들은 보유 머니 안에서 공개 입찰해요.",
      "낙찰 후 감정가를 공개하고, 남은 머니와 물건 가치로 순위를 정해요.",
    ],
  },
  {
    id: "word-liar",
    title: "제시어 라이어 게임",
    roomTitle: "제시어 라이어 게임",
    genre: "심리, 추리",
    summary: "비슷한 설명 속, 정체를 숨긴 라이어를 찾아보세요.",
    players: "3~30명",
    format: "3가지 라이어 방식",
    tags: ["제시어", "눈치", "투표"],
    highlights: [
      "카테고리와 라이어 방식을 골라 시작해요.",
      "제시어를 직접 말하지 않고 특징이나 경험을 설명해요.",
      "과반수 투표로 라이어를 찾고, 라이어는 마지막 제시어 추리에 도전해요.",
    ],
  },
  {
    id: "lobby",
    title: "자유 게임 대기실",
    roomTitle: "오늘의 예능 게임",
    genre: "자유 진행",
    summary: "참가자를 모아 직접 준비한 게임을 진행해요.",
    players: "2~30명",
    format: "진행자가 직접 진행",
    tags: ["자유 규칙", "대기열", "준비 확인"],
    highlights: [
      "진행자가 규칙과 미션을 직접 준비해요.",
      "참가자는 닉네임을 정하고 준비 완료를 눌러요.",
      "방장이 직접 게임을 시작하고 점수를 계산해요.",
    ],
  },
];
