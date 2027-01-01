export const FOLEY_MIN = 4;
export const FOLEY_FILM_IDS = ["store", "space", "ghost", "sea"] as const;
export type FoleyFilmId = (typeof FOLEY_FILM_IDS)[number];
export const DEFAULT_FOLEY_FILM = FOLEY_FILM_IDS[0];
export const FOLEY_FILMS = {
  store: {
    title: "우당탕 심야 편의점",
    synopsis: "고양이가 캔을 쏟아 잠에서 깬 직원이 바나나 껍질에 미끄러져요.",
    still: 4600,
  },
  space: {
    title: "우주 도넛 대소동",
    synopsis: "배고픈 외계인이 거대한 도넛을 잡으려다 우주선째 끌려가요.",
    still: 4900,
  },
  ghost: {
    title: "겁쟁이 유령의 성",
    synopsis: "재채기로 갑옷을 무너뜨린 꼬마 유령이 생쥐를 보고 줄행랑쳐요.",
    still: 4920,
  },
  sea: {
    title: "집게왕의 진주 추격전",
    synopsis: "꼬마 게가 소용돌이에 휩쓸린 진주를 쫓아 복어와 해파리 사이를 헤엄쳐요.",
    still: 4900,
  },
} satisfies Record<FoleyFilmId, { title: string; synopsis: string; still: number }>;
export const FOLEY_MAX = 16;
export const FOLEY_FILM_MS = 30_000;
export const FOLEY_RATE = 16_000;
export const FOLEY_RECORD_SECONDS = 360;
export const FOLEY_PREFETCH_MS = 6000;
export const FOLEY_VOTE_SECONDS = 60;
export const FOLEY_AWARDS = [
  "최고의 효과음상",
  "가장 웃긴 효과음상",
  "싱크로율 100%상",
  "정체불명의 소리상",
] as const;

export type FoleyCue = {
  id: number;
  label: string;
  hint: string;
  at: number;
  duration: number;
};

// Offsets and recording lengths in milliseconds. IDs 0–8 carry the main story.
export const FOLEY_CUES: FoleyCue[] = [
  {
    id: 0,
    label: "자동문 열리는 소리",
    hint: "유리문이 양쪽으로 스르륵 열려요.",
    at: 500,
    duration: 1000,
  },
  {
    id: 1,
    label: "고양이 울음",
    hint: "주황 고양이가 가게 안을 보며 야옹 해요.",
    at: 4300,
    duration: 1500,
  },
  {
    id: 2,
    label: "직원의 코골이",
    hint: "계산대에서 잠든 직원이 드르렁, 쿨쿨.",
    at: 6200,
    duration: 2000,
  },
  {
    id: 3,
    label: "고양이 점프",
    hint: "고양이가 뒷발로 바닥을 차고 폴짝 뛰어요.",
    at: 9500,
    duration: 1500,
  },
  { id: 4, label: "캔 와르르", hint: "쌓아 둔 캔이 한꺼번에 무너져요.", at: 12300, duration: 2000 },
  {
    id: 5,
    label: "깜짝 놀란 직원",
    hint: "직원이 눈을 번쩍 뜨며 짧게 비명을 질러요.",
    at: 16350,
    duration: 1500,
  },
  {
    id: 6,
    label: "바나나 껍질에 미끄덩",
    hint: "직원이 껍질을 밟고 한참을 휘청거려요.",
    at: 19600,
    duration: 3000,
  },
  {
    id: 7,
    label: "계산대에 콩",
    hint: "직원이 계산대에 부딪혀 머리 위로 별이 돌아요.",
    at: 23350,
    duration: 1500,
  },
  {
    id: 8,
    label: "고양이의 승리 웃음",
    hint: "의기양양한 고양이가 마지막에 한바탕 웃어요.",
    at: 27450,
    duration: 2500,
  },
  {
    id: 9,
    label: "입장 알림음",
    hint: "문이 열리자 맑은 종소리가 딩동 울려요.",
    at: 1500,
    duration: 1000,
  },
  {
    id: 10,
    label: "고양이 발소리",
    hint: "작은 발로 살금살금 가게에 들어와요.",
    at: 3100,
    duration: 1000,
  },
  {
    id: 11,
    label: "콧방울 터지는 소리",
    hint: "잠든 직원의 코끝에서 부푼 방울이 톡 터져요.",
    at: 8350,
    duration: 1000,
  },
  {
    id: 12,
    label: "고양이 착지",
    hint: "공중에 뜬 고양이가 네 발로 사뿐 내려앉아요.",
    at: 11100,
    duration: 1000,
  },
  {
    id: 13,
    label: "굴러가는 캔",
    hint: "캔 하나가 바닥을 따라 데굴데굴 굴러요.",
    at: 14600,
    duration: 1500,
  },
  {
    id: 14,
    label: "다급한 발소리",
    hint: "직원이 고양이를 향해 급히 달려가요.",
    at: 18000,
    duration: 1500,
  },
  {
    id: 15,
    label: "바코드 인식음",
    hint: "계산대의 바코드 기계가 삑 울려요.",
    at: 25300,
    duration: 1500,
  },
];

type FoleyRound = {
  // Rooms created before film selection always play the convenience store.
  filmId?: FoleyFilmId;
  runId: string;
  stage: "lobby" | "recording" | "screening" | "voting" | "result";
  players: { id: string; nickname: string }[];
  slots: { cueId: number; playerId: string; submitted: boolean }[];
  startsAt: number;
  endsAt: number | null;
  audioExpiresAt: number;
  interrupted: boolean;
};

export type FoleyState = FoleyRound & {
  ballots: { playerId: string; votes: number[] }[];
};

export type FoleyView = FoleyRound & {
  serverNow: number;
  myVotes: number[] | null;
  voteCount: number;
  awards: { name: string; cueIds: number[]; votes: number }[];
};
