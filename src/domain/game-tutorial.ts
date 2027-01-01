import { AUCTION_GUIDE } from "./auction-game";
import { creativeTutorial } from "./creative-tutorial";
import {
  CLOCKTOWER_TITLE,
  FOLEY_TITLE,
  ICE_BRAWL_TITLE,
  RACING_TITLE,
  SECRET_MISSION_TITLE,
  WITNESS_TITLE,
} from "./game-catalog";
import { ICE_COUNTDOWN_SECONDS, ICE_DURATION_MS } from "./ice-brawl";
import {
  FOLEY_AWARDS,
  FOLEY_FILM_MS,
  FOLEY_MAX,
  FOLEY_MIN,
  FOLEY_RECORD_SECONDS,
  FOLEY_VOTE_SECONDS,
} from "./foley";
import {
  SECRET_CONFIRM_SECONDS,
  SECRET_DURATION_SECONDS,
  SECRET_MAX,
  SECRET_MIN,
  SECRET_PER_PLAYER,
} from "./secret-mission";
import { RACE_COUNTDOWN_SECONDS } from "./racing-game";
import {
  WITNESS_ANSWER_SECONDS,
  WITNESS_OBSERVE_SECONDS,
  WITNESS_PER_ROUND,
  WITNESS_ROUNDS,
  WITNESS_TOTAL,
} from "./witness";
import { TEMPERATURE_MODE_INFO, type TemperatureMode } from "./temperature-game";
import { TOAST_MODE_INFO, type ToastMode } from "./toast-game";
import type { WordMode } from "./word-liar";
export type TutorialGame =
  | "clocktower"
  | "foley"
  | "secret-mission"
  | "witness"
  | "ice-brawl"
  | "racing"
  | "snap-pang"
  | "mafia"
  | "mbti-intro"
  | "word-liar"
  | "auction"
  | "lobby"
  | "mbti"
  | "toast"
  | "temperature"
  | "drawing"
  | "clue";
export type TutorialAudience = "player" | "host";
export type TutorialStep = { title: string; body: string; action: string };
export type GameTutorialCopy = {
  title: string;
  summary: string;
  goal: string;
  facts: string[];
  player: TutorialStep[];
  host: TutorialStep[];
  finish: string;
  tips: string[];
  questions: { question: string; answer: string }[];
};
const commonHost: TutorialStep = {
  title: "링크, QR로 초대해요",
  body: "진행자는 방을 만들고 참가 링크나 QR을 공유해요. 참가자는 회원가입 없이 들어오며, 정원이 차면 접속한 순서대로 기다려요. 진행자도 대기실에서 ‘플레이어로 참가’를 누르면 정원에 1명으로 포함돼요.",
  action: "참가 링크 복사 또는 QR 크게 보기 → 모두에게 공유",
};
const waitForReady: TutorialStep = {
  title: "모두 준비되면 시작해요",
  body: "입장한 참가자들이 닉네임을 저장하고 준비를 마쳐야 해요. 최소 인원이 모여도 한 명이라도 준비 중이면 시작할 수 없어요.",
  action: "준비 인원 확인 → 게임 시작",
};
const intro: GameTutorialCopy = {
  title: "MBTI 자기소개 게임",
  summary: "상황에 대한 내 반응을 소개하고, 다른 사람들의 MBTI를 맞혀요.",
  goal: "나를 제외한 모든 참가자의 MBTI를 가장 먼저 전부 맞히면 승리해요.",
  facts: ["참가자 3~30명", "호스트 참가 가능", "탈락 없이 함께"],
  player: [
    {
      title: "닉네임과 내 MBTI를 저장해요",
      body: "링크, QR로 입장한 뒤 닉네임과 본인이 선택한 MBTI를 저장하고 준비 완료를 눌러요. 입력한 MBTI는 게임이 끝나면 해당 게임 참가자들에게 공개돼요.",
      action: "닉네임, 내 MBTI 입력 → 저장 → 준비 완료",
    },
    {
      title: "내 차례에 상황 속 반응을 소개해요",
      body: "모두에게 같은 상황이 보여요. 예를 들어 여행 중 예약한 식당이 문을 닫았다면 어떻게 행동할지 이야기해요. 소개가 끝나면 설명 완료를 누르면 다음 사람으로 넘어가요.",
      action: "내 차례에 이야기하기 → 설명 완료",
    },
    {
      title: "듣는 동안 미리 추리해도 좋아요",
      body: "자신을 제외한 모든 사람의 MBTI를 선택해요. 설명이 진행되는 동안에는 자유롭게 선택, 수정할 수 있지만 제출은 할 수 없어요. 전원의 소개가 끝나면 제출 버튼이 열려요.",
      action: "각 사람의 MBTI 선택 → 모두 소개한 뒤 이번 라운드 추리 제출",
    },
    {
      title: "맞힌 개수로 다시 추리해요",
      body: "예를 들어 2명 O, 1명 X는 세 사람 중 두 사람을 맞혔다는 뜻이에요. 누구를 맞히고 틀렸는지는 알려주지 않아요. 전부 맞힌 사람이 없으면 진행자가 다음 상황을 열어요.",
      action: "내 정답, 오답 개수 확인 → 다음 상황에서 다시 소개, 추리",
    },
    {
      title: "전원을 맞히거나 마지막 라운드까지 진행해요",
      body: "누군가 전원을 맞히면 즉시 끝나요. 정답자가 없어도 진행자가 정한 마지막 라운드가 끝나면 모두의 MBTI를 공개해요. 다른 사람이 틀려도 탈락하지 않아요.",
      action: "공개된 MBTI 확인 → 서로의 소개를 돌아보기",
    },
  ],
  host: [
    commonHost,
    {
      ...waitForReady,
      body: "참가자들이 닉네임과 내 MBTI를 저장하고 모두 준비해야 해요. 방을 만들 때 1~10라운드를 정해요. 게임이 끝나기 전에는 참가자마다 자신의 MBTI만 확인할 수 있어요.",
    },
    {
      title: "설명 순서를 안내해요",
      body: "화면에 나온 상황을 읽고 차례대로 소개하게 해요. 참가자가 설명 완료를 누르면 다음 차례로 넘어가요. 필요하면 진행자가 다음 차례로 버튼으로 넘길 수 있어요.",
      action: "상황 읽기 → 순서대로 소개 → 필요하면 다음 차례로",
    },
    {
      title: "추리 제출과 결과를 확인해요",
      body: "모두 소개하면 제출할 수 있어요. 전원이 제출하면 라운드 결과가 나와요. 제출하지 못한 사람이 있다면 확인 후 이번 라운드를 마칠 수 있어요. 전원 정답이 나오면 즉시 종료해요.",
      action: "제출 인원 확인 → 결과 확인 → 다음 라운드 시작",
    },
  ],
  finish: "최초 전원 정답 또는 마지막 라운드 종료 → 모두의 MBTI 공개",
  tips: [
    "내 MBTI 자체를 소개 중에 직접 말하지 말고, 상황에 대한 말과 행동을 설명해보세요.",
    "MBTI는 본인이 선택한 자기소개 정보예요. 같은 유형도 다르게 반응할 수 있어요.",
    "제출한 추리는 그 라운드에서 수정할 수 없어요.",
  ],
  questions: [
    {
      question: "MBTI 네 글자는 무슨 뜻인가요?",
      answer:
        "E/I는 외향, 내향, S/N은 감각, 직관, T/F는 사고, 감정, J/P는 판단, 인식을 뜻해요. 게임 화면의 ‘MBTI 글자 뜻 보기’에서도 확인할 수 있어요.",
    },
    {
      question: "아직 설명 중인데 선택해도 되나요?",
      answer: "네. 미리 선택하거나 바꿔도 돼요. 제출만 전원의 설명이 끝난 뒤에 가능해요.",
    },
    {
      question: "2명 O, 1명 X면 누구를 틀렸는지 알 수 있나요?",
      answer:
        "아니요. 맞힌 사람의 수만 알려줘요. 다음 상황의 소개를 듣고 선택을 다시 조합해보세요.",
    },
  ],
};
const auction: GameTutorialCopy = {
  title: "수상한 경매장",
  summary: "돌아가며 판매자가 되어 물건을 설득해서 팔고, 나머지는 진짜 가치를 추리해 입찰해요.",
  goal: "남은 머니 + 산 물건의 감정가를 합친 최종 자산이 가장 많으면 우승!",
  facts: ["3~30명", "판매자만 감정가를 알아요", "게임 머니, 실제 결제 없음"],
  player: [
    ...AUCTION_GUIDE.steps.map((step) => ({
      title: step.title,
      body: step.detail,
      action: step.action,
    })),
    {
      title: "손익 계산 예시",
      body: "감정가 100G 물건이 140G에 팔리면 판매자는 +40G, 구매자는 −40G예요. 반대로 70G에 사면 구매자가 +30G 이득이에요.",
      action: "감정가보다 싸게 사고, 비싸게 팔기",
    },
  ],
  host: [
    commonHost,
    {
      ...waitForReady,
      body: "물건 수(총 라운드)는 참가자 수보다 많아야 해요. 모두 준비하면 시작해요.",
    },
    {
      title: "소개가 끝나면 입찰을 열어요",
      body: "판매자가 물건을 다 소개하면 ‘소개 완료, 입찰 시작’을 눌러요. 입찰은 시간이 끝나면 자동 마감되고, ‘지금 경매 마감’으로 일찍 끝낼 수도 있어요.",
      action: "소개 완료, 입찰 시작 → 마감",
    },
    {
      title: "결과를 보고 다음 물건으로",
      body: "감정가와 손익이 공개되면 이야기를 나눈 뒤 ‘다음 물건으로’를 눌러요. 마지막 물건이 끝나면 최종 순위가 나와요.",
      action: "손익 확인 → 다음 물건으로",
    },
  ],
  finish:
    "정한 물건을 모두 경매하면 끝나요. 남은 머니 + 산 물건의 감정가가 가장 많은 사람이 우승이에요.",
  tips: [
    "화면 위 ‘내 할 일’ 카드에 지금 해야 할 일이 크게 나와요.",
    "판매자는 감정가를 직접 말하지 말고 물건의 매력으로 설득해요.",
    "입찰은 취소할 수 없어요. 신중하게 불러요.",
    "판매자는 매입금 때문에 잠깐 머니가 마이너스가 될 수 있어요. 팔리면 회복돼요.",
  ],
  questions: [
    {
      question: "물건을 사면 손해 아닌가요?",
      answer: "산 물건의 감정가도 최종 자산에 들어가요. 감정가보다 싸게 사면 그만큼 이득이에요.",
    },
    {
      question: "아무도 입찰하지 않으면요?",
      answer: "유찰이에요. 판매자에게 먼저 빠진 매입금(감정가)을 그대로 돌려줘요.",
    },
    {
      question: "머니가 마이너스여도 판매할 수 있나요?",
      answer: "네. 판매자는 감정가만큼 먼저 빠지기 때문에 잠깐 마이너스가 될 수 있어요.",
    },
  ],
};
const lobby: GameTutorialCopy = {
  title: "자유 게임 대기실",
  summary: "함께 모여 준비하고, 진행자가 정한 미션이나 게임을 자유롭게 즐겨요.",
  goal: "링크, QR 입장과 준비 확인을 도와주는 공통 대기실이에요. 자동 문제, 점수, 승패 판정은 없어요.",
  facts: ["참가자 2~30명", "호스트 참가 가능", "규칙은 직접 안내"],
  player: [
    {
      title: "링크, QR로 입장해요",
      body: "공유받은 참가 링크를 열거나 QR을 찍어요. 정원이 차면 대기 순서가 표시되고 빈자리가 나면 자동 입장해요.",
      action: "링크 열기 또는 QR 스캔 → 입장 상태 확인",
    },
    {
      title: "닉네임을 저장하고 준비해요",
      body: "입장했다면 사용할 닉네임을 정하고 저장한 뒤 준비 완료를 눌러요. 닉네임을 다시 바꾸면 준비가 해제돼요.",
      action: "닉네임 저장 → 준비 완료",
    },
    {
      title: "진행자의 안내를 따라요",
      body: "모두 준비되면 진행자가 시작해요. 화면에서 자동 문제가 나오지는 않아요. 진행자가 직접 정한 미션과 승리 조건을 듣고 함께 플레이해요.",
      action: "규칙 듣기 → 함께 플레이 → 종료 안내 확인",
    },
  ],
  host: [
    commonHost,
    waitForReady,
    {
      title: "규칙과 미션을 직접 안내해요",
      body: "게임 시작 후 미션, 제한 시간, 점수와 승리 조건은 진행자가 직접 알려줘요. 자동 진행이 필요하면 MBTI 자기소개, 제시어 라이어, 수상한 경매장 중 선택해주세요.",
      action: "규칙 안내 → 게임 시작 → 이번 라운드 종료",
    },
    {
      title: "다시 준비하거나 방을 닫아요",
      body: "한 라운드를 마친 뒤 다음 라운드를 준비하면 참가자들의 준비가 초기화돼요. 게임방 닫기는 모두를 퇴장시키며 같은 방을 다시 열 수 없어요.",
      action: "다음 라운드 준비 또는 게임방 닫기",
    },
  ],
  finish: "진행자가 직접 정한 승리 조건과 종료 안내를 따라요.",
  tips: [
    "참가자는 회원가입 없이 입장할 수 있어요.",
    "대기실 화면을 오래 닫으면 자리가 해제될 수 있어요. 진행 중에는 자리를 유지해요.",
  ],
  questions: [
    {
      question: "시작했는데 문제가 나오지 않아요",
      answer:
        "자유 게임 대기실은 모임과 준비 확인을 위한 화면이에요. 진행자가 직접 미션을 알려줘요. 자동 게임을 원하면 방 생성 시 다른 게임을 선택해주세요.",
    },
    {
      question: "진행자도 참가 인원에 포함되나요?",
      answer:
        "대기실에서 ‘플레이어로 참가’를 선택하면 정원에 1명으로 포함돼요. 진행만 맡는 경우에는 자리를 차지하지 않아요.",
    },
  ],
};
/** 건배의 눈치 explains only the chosen mode. */
function toastTutorial(variant?: string): GameTutorialCopy {
  const id: ToastMode = variant === "target" ? "target" : "basic";
  const mode = TOAST_MODE_INFO[id];
  const basic = id === "basic";
  const player = mode.steps.map((step) => ({
    title: step.title,
    body: step.detail,
    action: step.action,
  }));
  return {
    title: `건배의 눈치, ${mode.title}`,
    summary: mode.description,
    goal: `${mode.rules}이에요. 모두 한 번씩 질문하면 1라운드, 점수가 가장 높은 사람이 1등!`,
    facts: ["3~30명", "누가 건배했는지는 비공개", "건배는 선택일 뿐, 음주는 자유"],
    player: [
      ...player,
      {
        title: "1등의 마지막 한마디",
        body: "게임이 끝나면 1등이 한 사람과 지난 질문 하나를 골라 ‘건배였어요?’ 하고 직접 물어봐요. 화면은 답을 공개하지 않아요.",
        action: "1등: 참가자와 질문 고르기 → 말로 이야기하기",
      },
    ],
    host: [
      commonHost,
      waitForReady,
      {
        title: "결과는 자동으로 공개돼요",
        body: "모두 고르거나 시간이 끝나면 건배 인원이 공개돼요. 이야기를 나눈 뒤 ‘다음 질문으로’를 눌러요.",
        action: "제출 현황 확인 → 결과 → 다음 질문으로",
      },
      {
        title: "질문이 어려우면 차례를 건너뛰어요",
        body: "질문자가 질문을 고르는 중에만 0점으로 건너뛸 수 있어요.",
        action: "필요할 때 ‘질문 차례 건너뛰기’",
      },
    ],
    finish:
      "모두 정한 라운드만큼 질문하면 끝나요. 점수가 가장 높은 사람이 1등이고, 1등이 마지막 한마디를 해요.",
    tips: [
      "화면 위 ‘내 할 일’ 카드에 지금 해야 할 일이 크게 나와요.",
      "질문자도 건배, 패스를 골라요. 내 선택도 건배 인원에 들어가요.",
      basic
        ? "예상 인원을 내지 못하면 그 차례는 0점이에요."
        : "목표 인원이 0명이나 전원이면 아무도, 모두 건배할 질문을 만들어요.",
      "건배는 버튼 이름일 뿐이에요. 음주는 의무가 아니에요.",
    ],
    questions: [
      basic
        ? {
            question: "질문자 예상은 다른 사람도 보나요?",
            answer: "아니요. 결과가 공개될 때 실제 인원과 함께 보여줘요.",
          }
        : {
            question: "목표 인원은 누가 보나요?",
            answer: "질문자에게만 보이고, 결과가 공개될 때 모두에게 보여줘요.",
          },
      {
        question: "시간 안에 못 고르면요?",
        answer:
          "패스로 자동 처리돼요. 몇 명이 자동 패스됐는지만 알려주고 누구인지는 공개하지 않아요.",
      },
    ],
  };
}
/** 마음의 온도 explains only the chosen mode. */
function temperatureTutorial(variant?: string): GameTutorialCopy {
  const id: TemperatureMode = variant === "deduction" ? "deduction" : "basic";
  const mode = TEMPERATURE_MODE_INFO[id];
  const basic = id === "basic";
  const player = mode.steps.map((step) => ({
    title: step.title,
    body: step.detail,
    action: step.action,
  }));
  return {
    title: `마음의 온도, ${mode.title}`,
    summary: mode.description,
    goal: `${mode.rules}이에요. 공동 1등은 모두 1점, 점수를 가장 많이 모으면 우승!`,
    facts: [
      basic ? "3~30명, 말로 설명하는 게임" : "3~30명, 글로 쓰는 게임",
      "주제마다 0과 100의 뜻이 달라요",
      "호스트도 참가 가능",
    ],
    player,
    host: [
      commonHost,
      waitForReady,
      basic
        ? {
            title: "설명이 끝나면 숫자 고르기를 열어요",
            body: "설명하는 사람이 다 말하면 ‘숫자 고르기 열기’를 눌러요. 30초가 지나면 자동으로 열려요. 설명이 어려우면 이번 차례를 건너뛸 수 있어요.",
            action: "설명 듣기 → 숫자 고르기 열기",
          }
        : {
            title: "모두 쓰면 줄 세우기가 자동으로 열려요",
            body: "모두 상황을 내거나 시간이 끝나면 줄 세우기 단계로 넘어가요. 상황을 낸 사람만 줄을 세워요.",
            action: "제출 현황 확인 → 결과 기다리기",
          },
      {
        title: "결과를 보며 이야기를 이어가요",
        body: "결과가 공개되면 서로 왜 그렇게 느꼈는지 들어본 뒤 ‘다음’을 눌러요. 마지막에는 최종 순위가 나와요.",
        action: "결과 확인 → 다음 차례 또는 최종 순위",
      },
    ],
    finish: basic
      ? "모두 정한 라운드만큼 설명을 마치면 끝나요. 점수가 가장 높은 사람이 우승이에요."
      : "정한 라운드만큼 줄 세우기를 마치면 끝나요. 점수가 가장 높은 사람이 우승이에요.",
    tips: [
      "화면 위 ‘내 할 일’ 카드에 지금 해야 할 일이 크게 나와요.",
      basic
        ? "설명할 때 숫자 자체나 ‘절반쯤’ 같은 표현은 피하고 상황으로만 말해요."
        : "상황은 누구나 떠올릴 수 있게 짧고 구체적으로 써요.",
      "상황에는 실명, 연락처 등 개인 정보를 넣지 마세요.",
      "제한시간에 제출하지 않으면 그 차례는 0점이에요.",
    ],
    questions: basic
      ? [
          {
            question: "설명하는 사람도 점수를 받나요?",
            answer: "설명하는 차례에는 쉬어요. 다른 사람 차례에 숫자를 맞히면서 점수를 모아요.",
          },
          {
            question: "비밀 숫자는 누가 볼 수 있나요?",
            answer: "설명하는 사람만 볼 수 있어요. 결과가 공개될 때 모두에게 보여줘요.",
          },
        ]
      : [
          {
            question: "같은 숫자를 고른 상황은 어떻게 되나요?",
            answer:
              "같은 숫자끼리의 앞뒤는 채점에서 빼요. 숫자가 모두 같으면 그 라운드는 모두 0점이에요.",
          },
          {
            question: "다른 사람 숫자를 미리 볼 수 있나요?",
            answer: "아니요. 줄 세우기에서는 이름과 상황만 보이고, 숫자는 결과에서 공개돼요.",
          },
        ],
  };
}
const snapPang: GameTutorialCopy = {
  title: "스냅 팡 3D",
  summary: "테이블 모임에서 카메라로 색깔, 사물, 3D 아바타 표정을 겨루는 3D 물리 파티 게임이에요.",
  goal: "라운드마다 높은 정확도와 빠른 반응, 포커페이스로 점수를 모아 최종 3D 시상대에 오르세요.",
  facts: ["참가자 2~12명", "영상 서버 전송 없음", "얼굴 비노출 모드 지원"],
  player: [
    {
      title: "카메라를 켜고 참여해요",
      body: "색깔, 물건 찾기는 후면 카메라로 주변 물건만, 웃음 참기, 표정 릴레이는 전면 카메라로 내 얼굴을 비춰요. 영상은 내 기기에서만 분석하고 서버로 보내지 않아요. 게임이 시작되면 카메라 권한을 허용해주세요.",
      action: "닉네임 저장 → 준비 완료 → 카메라 권한 허용",
    },
    {
      title: "색깔 찾기",
      body: "알림으로 뜬 색깔과 같은 색 물건을 주변에서 찾아요. 화면 가운데 원에 물건을 맞추고 셔터를 누르면, 색이 비슷할수록 높은 점수를 받아요.",
      action: "가운데 원에 색깔 맞추기 → 셔터 누르기 (1~3위 차등 득점)",
    },
    {
      title: "물건 찾기",
      body: "알림으로 뜬 물건(컵, 병, 휴대폰, 가방 등)을 카메라에 비추고 잠깐 멈추면 자동으로 찍혀요. 빨리 찾을수록 높은 점수를 받아요.",
      action: "물건을 화면에 비추기 → 초록 상자가 차면 자동 촬영",
    },
    {
      title: "웃음 참기, 표정 릴레이",
      body: "웃음 참기에서는 공격자 한 명이 카드 미션으로 웃기고, 나머지는 무표정을 지켜요. 웃으면 내 폭탄이 터져요! 표정 릴레이는 제시된 표정 2개를 순서대로 지으면 성공이에요. 원하면 내 얼굴 대신 3D 아바타만 보이게 가릴 수 있어요.",
      action: "웃음 참기: 무표정 버티기, 표정 릴레이: 표정을 잠깐 유지하며 순서대로",
    },
  ],
  host: [
    commonHost,
    {
      ...waitForReady,
      body: "방 설정에서 색깔 모드, 물건 모드, 표정 모드, 랜덤 모드 중 하나를 골라요. 색깔, 물건 모드는 얼굴을 찍지 않아 첫 만남에도 부담이 없어요.",
    },
    {
      title: "자동 타이머와 일시정지, 다음 단계",
      body: "브리핑, 플레이, 결산 단계는 서버 타이머로 자동 전환돼요. 모임 대화가 길어지면 일시정지하거나 다음 단계 버튼으로 템포를 조절할 수 있어요.",
      action: "게임 시작 → 필요 시 일시정지 / 다음 단계",
    },
  ],
  finish: "모든 라운드 종료 → 3D 물리 시상대에서 최종 순위 확인",
  tips: [
    "카메라 영상은 내 기기 안에서만 분석하며 서버로 전송하거나 저장하지 않아요.",
    "첫 만남 번개라면 색깔 모드나 물건 모드를 고르세요. 얼굴을 찍지 않고 후면 카메라만 써요.",
    "웃음 참기 폭탄에서 다른 참가자 폭탄이 빨갛게 부풀어 오르면 집중 공격해보세요!",
  ],
  questions: [
    {
      question: "내 얼굴이나 방 안 영상이 서버에 저장되나요?",
      answer:
        "아니요. 모든 색상, 사물, 표정 인식은 내 스마트폰 브라우저 안에서만 처리되고 점수와 상태 숫자만 서버로 보내요.",
    },
    {
      question: "카메라를 켤 수 없는 환경이면 못 하나요?",
      answer:
        "아니요. 카메라 권한을 거부하거나 기기가 지원하지 않아도 화면 안의 대체 미니게임(컬러 룰렛, 빠른 매칭, 균형 잡기)으로 함께 즐길 수 있어요.",
    },
    {
      question: "어두운 술집이나 조명에서도 색깔 판정이 공정한가요?",
      answer:
        "단순 RGB가 아니라 사람 눈 기준 색 공간(CIE Lab)과 밝기 보정을 적용해 조명이 달라도 비슷한 색감을 공정하게 채점해요.",
    },
  ],
};
const mafiaTutorial: GameTutorialCopy = {
  title: "자동 사회자 마피아",
  summary: "사회자 없이 모두가 플레이어로 참여하는 고속 파티 마피아 심리전이에요.",
  goal: "시민 팀은 모든 마피아를 찾아내고, 마피아 팀은 생존 인원의 절반 이상을 차지하면 승리해요. 광대는 낮 투표로 처형당하면 단독 승리해요!",
  facts: ["참가자 4~20명", "자동 사회자, 타이머", "광대(6인+) 옵션 지원"],
  player: [
    {
      title: "내 비밀 역할을 몰래 확인해요",
      body: "게임이 시작되면 각자 휴대폰에 비밀 역할이 배정돼요. 내 역할을 확인하고 ‘화면 가리기’를 누르면 옆 사람에게 숨길 수 있어요.",
      action: "내 역할 확인 → ‘역할 확인 완료’ 누르기",
    },
    {
      title: "밤 행동 (15~30초)",
      body: "마피아는 동료를 제외한 생존자 중 습격 대상을 골라요. 경찰은 한 명을 조사해 마피아인지 확인하고, 의사는 한 명을 보호해요. 시민과 광대도 ‘밤 확인 완료’를 눌러요.",
      action: "내 역할에 따라 대상 선택 또는 밤 확인 완료",
    },
    {
      title: "낮에 토론하고 용의자를 지목해요",
      body: "토론이 끝나면 다른 생존자 한 명을 지목하거나 기권해요. 단독 최다 득표자가 기권보다 많은 표를 받으면 최후 변론을 해요. 최다 득표자가 여럿이거나 기권이 최다 득표 수 이상이면 처형 없이 다음 밤을 맞아요.",
      action: "생존자 과반이 ‘바로 투표하기’를 누르면 토론을 일찍 마칠 수 있어요.",
    },
    {
      title: "최후 변론을 듣고 찬반을 정해요",
      body: "지목된 사람에게 최대 15초의 변론 시간이 있어요. 변론 후에는 그 사람을 제외한 생존자만 투표해요. 처형 찬성이 반대보다 많으면 처형하고, 동률이거나 반대가 많으면 살아남아요.",
      action: "지목된 사람은 변론하기, 나머지 생존자는 처형 찬반 투표하기",
    },
  ],
  host: [
    commonHost,
    {
      ...waitForReady,
      body: "호스트도 ‘플레이어로 참가’를 눌러 함께 플레이할 수 있어요. 사회자 역할은 서버가 자동으로 맡고, 진행 중에는 비공개 역할이 호스트 화면에도 노출되지 않아 공정해요.",
    },
    {
      title: "타이머 일시정지 & 다음 단계 조절",
      body: "밤, 낮, 변론, 투표 단계는 자동으로 넘어가요. 현장 토론이 길어지거나 빨리 넘기고 싶을 때만 일시정지/다음 단계 버튼을 사용하세요.",
      action: "게임 시작 → 필요 시 일시정지 / 다음 단계",
    },
  ],
  finish:
    "모든 마피아가 탈락하면 시민 팀이, 마피아가 생존자의 절반 이상이면 마피아 팀이 승리해요. 광대가 낮 투표로 처형되면 광대가 즉시 단독 승리해요.",
  tips: [
    "시민과 광대도 밤에 ‘밤 확인’ 버튼을 꼭 눌러주세요. 화면을 만지는 소리로 정체가 들키지 않아요.",
    "역할 카드의 ‘화면 가리기’와 ‘역할 보기’로 내 역할을 숨기거나 확인할 수 있어요.",
    "6명 이상이면 광대 옵션을 켜보세요! 수상하게 굴던 사람이 사실 광대일 수 있어 추리가 훨씬 재밌어져요.",
  ],
  questions: [
    {
      question: "의사가 어젯밤 보호한 사람을 오늘 밤 또 보호할 수 있나요?",
      answer: "아니요. 연속 2박 같은 사람을 보호할 수 없도록 자동으로 막혀 있어요.",
    },
    {
      question: "투표에서 동률이 나오면 어떻게 되나요?",
      answer:
        "지목 투표에서는 최다 득표자가 여럿이거나 기권이 최다 득표 수 이상이면 아무도 지목하지 않아요. 최종 찬반 투표에서 동률이면 지목된 사람이 살아남아요.",
    },
    {
      question: "호스트가 진행자 모드로 보면 마피아가 누군지 보이나요?",
      answer:
        "진행자 모드에서는 생존자의 역할이 비밀이에요. ‘탈락 시 정체 공개’를 켜면 탈락한 사람의 역할이 공개되고, 게임이 끝나면 모든 역할을 확인할 수 있어요.",
    },
  ],
};
const foleyTutorial: GameTutorialCopy = {
  title: FOLEY_TITLE,
  summary: "방장이 고른 무성 애니메이션에 친구들과 효과음을 나눠 입혀요.",
  goal: "장면에 어울리는 소리를 만들고 함께 영화를 본 뒤 부문별 수상자를 뽑아요.",
  facts: [
    `${FOLEY_MIN}~${FOLEY_MAX}명`,
    `녹음 최대 ${FOLEY_RECORD_SECONDS / 60}분`,
    `상영 ${FOLEY_FILM_MS / 1000}초`,
    `투표 ${FOLEY_VOTE_SECONDS}초`,
  ],
  player: [
    {
      title: "내가 맡은 소리를 확인해요",
      body: "한 사람당 효과음 1~3개를 맡아요. 장면에 어울리는 소리를 떠올리고 마이크 사용을 허용해요.",
      action: "내 장면 확인 → 마이크 허용",
    },
    {
      title: "짧게 녹음하고 들어 봐요",
      body: "입이나 주변 물건으로 소리를 내 보세요. 마음에 들 때까지 다시 녹음한 뒤 제출해요. 다른 사람의 대화나 음악은 담지 마세요.",
      action: "녹음 → 미리 듣기 → 제출",
    },
    {
      title: "영화를 보고 한 번에 투표해요",
      body: `상영이 끝나면 엔딩 크레딧에서 소리의 주인공을 확인해요. ${FOLEY_VOTE_SECONDS}초 안에 ${FOLEY_AWARDS.length}개 부문별로 효과음을 골라 한 번에 제출하세요.`,
      action: "함께 상영 → 크레딧 확인 → 투표",
    },
  ],
  host: [
    {
      ...commonHost,
      body: "방을 만들 때 애니메이션 한 편을 골라요. 시작 전에는 대기실의 게임방 설정에서 작품을 바꿀 수 있어요.",
    },
    waitForReady,
    {
      title: "소리가 모이면 상영을 시작해요",
      body: `제출된 소리가 하나 이상이면 호스트가 상영을 시작할 수 있어요. 녹음 시간 ${FOLEY_RECORD_SECONDS / 60}분이 끝나면 제출된 소리로 자동 상영해요.`,
      action: "호스트 기기 음량 확인 → 상영 → 투표 결과 함께 보기",
    },
  ],
  finish: `${FOLEY_AWARDS.join(", ")}을 뽑아요. 부문별 최다 득표자가 여럿이면 공동 수상해요.`,
  tips: [
    "여러 사람이 동시에 녹음할 때는 서로 조금 떨어져 보세요.",
    "상영할 때는 기본으로 호스트 기기에서 소리가 나요. 한 기기로 함께 들으면 소리가 겹치지 않아요.",
  ],
  questions: [
    {
      question: "누가 내 녹음을 들을 수 있나요?",
      answer:
        "이 게임방의 호스트와 참가자만 들어요. 녹음은 게임 시작 후 최대 30분간 보관해요. 공유 카드에는 수상자만 담고 녹음은 포함하지 않아요.",
    },
    {
      question: "영화를 다시 볼 수 있나요?",
      answer: "녹음 보관 시간이 지나기 전에 결과 화면에서 다시 상영할 수 있어요.",
    },
  ],
};
const secretMissionTutorial: GameTutorialCopy = {
  title: SECRET_MISSION_TITLE,
  summary: "친구들과 대화하고 식사하면서 나에게만 보이는 미션을 몰래 완수해요.",
  goal: "상대가 인정해 준 미션이 가장 많은 사람이 우승해요.",
  facts: [
    `${SECRET_MIN}~${SECRET_MAX}명`,
    `도전 ${SECRET_DURATION_SECONDS / 60}분`,
    `확인 ${SECRET_CONFIRM_SECONDS / 60}분`,
  ],
  player: [
    {
      title: "내 미션을 혼자 읽어요",
      body: `각자 다른 미션을 ${SECRET_PER_PLAYER}개씩 받아요. 자연스럽게 대화를 이어가며 상대가 먼저 말하거나 행동하도록 유도해요.`,
      action: "미션 확인 → 화면을 가리고 대화하기",
    },
    {
      title: "성공한 순간을 기록해요",
      body: "미션에 맞는 말이나 행동이 나오면 그 사람의 닉네임을 고르세요. 미션마다 한 명만 기록할 수 있어요.",
      action: "해당 미션에서 상대 선택 → 기록하기",
    },
    {
      title: "내가 했던 행동을 확인해요",
      body: `확인 시간이 되면 친구들이 나를 선택한 기록을 볼 수 있어요. ${SECRET_CONFIRM_SECONDS / 60}분 안에 내가 실제로 한 말이나 행동인지 판단하세요.`,
      action: "내게 온 기록마다 인정 또는 거절하기",
    },
  ],
  host: [
    commonHost,
    waitForReady,
    {
      title: "대화가 끝나면 기록을 확인해요",
      body: `${SECRET_DURATION_SECONDS / 60}분이 지나거나 모두 미션을 ${SECRET_PER_PLAYER}개씩 기록하면 확인 단계로 넘어가요. 호스트가 조금 일찍 확인을 시작할 수도 있어요.`,
      action: "각자 확인할 기록 안내 → 순위와 성공한 순간 함께 보기",
    },
  ],
  finish:
    "상대가 인정한 미션마다 1점이에요. 거절했거나 시간 안에 확인하지 않은 기록은 0점이고, 점수가 같으면 공동 순위예요.",
  tips: [
    "미션에 적힌 말을 그대로 해 달라고 부탁하거나 특정 행동을 직접 시키면 안 돼요.",
    "모임 분위기에 맞춰 편하게 대화해요. 누군가 불편해하면 그 미션은 건너뛰세요.",
  ],
  questions: [
    {
      question: "상대를 잘못 골랐어요. 바꿀 수 있나요?",
      answer:
        "미션을 진행하는 동안에는 기록을 취소하고 다시 선택할 수 있어요. 확인 단계가 시작되면 바꿀 수 없어요.",
    },
    {
      question: "다른 사람의 비밀 미션도 공개되나요?",
      answer:
        "확인 단계에서는 나를 고른 기록만 보여요. 게임이 끝나면 상대가 인정한 미션만 시간순으로 함께 볼 수 있어요.",
    },
  ],
};
const witnessTutorial: GameTutorialCopy = {
  title: WITNESS_TITLE,
  summary: `모두 같은 장면을 ${WITNESS_OBSERVE_SECONDS}초 동안 보고, 그림이 사라지면 기억을 더듬어 답을 골라요.`,
  goal: `장면 ${WITNESS_ROUNDS}개에 걸쳐 총 ${WITNESS_TOTAL}문제 중 가장 많이 맞히면 우승해요.`,
  facts: ["2~30명", `관찰 ${WITNESS_OBSERVE_SECONDS}초`, `문제당 ${WITNESS_ANSWER_SECONDS}초`],
  player: [
    {
      title: "장면을 눈에 담아요",
      body: `준비를 마치면 모두에게 같은 그림이 나타나요. ${WITNESS_OBSERVE_SECONDS}초 안에 물건의 위치와 색, 개수를 기억하세요.`,
      action: "가까운 곳부터 먼 곳까지 차례로 살펴보기",
    },
    {
      title: "기억한 단서로 답해요",
      body: `그림이 가려지면 ${WITNESS_PER_ROUND}문제가 한 문제씩 나와요. 각 문제마다 보기 4개 중 하나를 ${WITNESS_ANSWER_SECONDS}초 안에 고르세요.`,
      action: "문제를 읽고 정답이라고 생각하는 보기 누르기",
    },
    {
      title: "정답을 확인해요",
      body: "매 문제의 정답이 자동으로 공개돼요. 다음 장면이 나오면 새 단서에 집중하세요.",
      action: "정답 확인 → 다음 문제 또는 새 장면 기다리기",
    },
  ],
  host: [
    commonHost,
    waitForReady,
    {
      title: "함께 관찰하고 퀴즈를 풀어요",
      body: "관찰부터 정답 공개까지 자동으로 진행돼요. 직접 참여하려면 시작 전에 ‘플레이어로 참가’를 누르세요.",
      action: "마지막 문제의 정답 공개 후 최종 순위 확인",
    },
  ],
  finish:
    "정답 수가 같으면 맞힌 문제의 답변 시간을 합산해 짧은 사람이 앞서요. 시간까지 같으면 공동 순위예요.",
  tips: [
    "화면을 왼쪽, 가운데, 오른쪽으로 나눠 살펴보세요.",
    "답을 고를 때는 입으로 말하지 말고 각자 화면에서 누르세요.",
  ],
  questions: [
    {
      question: "문제를 풀 때 그림을 다시 볼 수 있나요?",
      answer: "답을 고르는 동안에는 그림이 가려져요. 관찰 시간에 최대한 많은 단서를 기억해 두세요.",
    },
    {
      question: "틀린 문제에 쓴 시간도 순위에 반영되나요?",
      answer: "맞힌 문제에 쓴 시간만 더해요. 먼저 정답 수를 비교하니 정확하게 고르는 게 중요해요.",
    },
  ],
};
const iceBrawlTutorial: GameTutorialCopy = {
  title: ICE_BRAWL_TITLE,
  summary: "점점 좁아지는 빙판에서 친구들을 밀어내는 실시간 개인전이에요.",
  goal: `${ICE_DURATION_MS / 60000}분 동안 상대를 물에 가장 많이 빠뜨리면 우승해요.`,
  facts: ["2~12명", "가로 화면", "밀어내기 1점"],
  player: [
    {
      title: "가로로 들고 준비해요",
      body: `닉네임을 저장하고 준비를 마치세요. 호스트가 시작하면 ${ICE_COUNTDOWN_SECONDS}초 동안 내 위치와 주변 상대를 살펴보세요.`,
      action: "닉네임 저장 → 가로 화면 확인 → 준비 완료",
    },
    {
      title: "방향을 잡고 돌진해요",
      body: "조이스틱으로 상대를 향해 움직이다가 돌진 버튼을 누르세요. 상대를 밀어 물에 빠뜨리면 1점을 얻어요.",
      action: "조이스틱으로 방향 잡기 → 돌진",
    },
    {
      title: "좁아지는 빙판을 살펴요",
      body: "바나나 껍질을 밟으면 미끄러져요. 굴러오는 눈덩이는 피하고 자석을 잡아 상대를 가까이 끌어당기세요.",
      action: "장애물 피하기 → 자석 획득 → 다시 돌진",
    },
  ],
  host: [
    commonHost,
    waitForReady,
    {
      title: "결과를 함께 확인해요",
      body: "시간이 다 되면 밀어내기 점수와 물에 빠진 횟수를 함께 확인할 수 있어요.",
      action: "최종 순위 확인 → 결과 카드 저장 또는 다시 도전",
    },
  ],
  finish: "점수가 같으면 물에 덜 빠진 사람이 앞서요. 빠진 횟수까지 같으면 공동 순위예요.",
  tips: [
    "빙판 위에서는 금방 멈추기 어려워요. 가장자리에 닿기 전에 안쪽으로 방향을 돌리세요.",
    "상대와 빙판 가장자리가 일직선이 되도록 위치를 잡고 돌진해 보세요.",
  ],
  questions: [
    {
      question: "물에 빠지면 탈락하나요?",
      answer: "잠시 뒤 빙판에 다시 나타나요. 얻은 점수는 그대로 유지돼요.",
    },
  ],
};
const racingTutorial: GameTutorialCopy = {
  title: RACING_TITLE,
  summary: "같은 해안도로를 각자 운전하고 완주 기록으로 순위를 겨뤄요.",
  goal: "1.5km를 가장 짧은 시간에 달리면 우승해요.",
  facts: ["2~12명", "가로 화면", "자동 가속"],
  player: [
    {
      title: "가로로 잡고 준비해요",
      body: `닉네임을 저장하고 휴대폰을 가로로 돌려요. 출발선에 3대씩 줄을 서고 ${RACE_COUNTDOWN_SECONDS}초 카운트다운이 끝나면 모두 출발해요.`,
      action: "닉네임 저장 → 가로 화면 확인 → 준비 완료",
    },
    {
      title: "좌우로 운전해요",
      body: "차는 자동으로 가속해요. 주황색 장애물에 부딪히면 속도가 떨어지고 파란 가속판을 밟으면 빨라져요.",
      action: "화면의 좌우 버튼 또는 키보드의 좌우 방향키, A, D 키로 조작",
    },
    {
      title: "시점을 바꿔요",
      body: "1인칭 운전석 시점은 운전자의 눈높이에서 도로를 보여줘요. 3인칭 추격 시점은 차 뒤에서 내 차와 도로를 함께 보여줘요.",
      action: "시점 버튼 또는 C 키로 전환",
    },
    {
      title: "기록을 확인해요",
      body: "결승선을 통과하면 내 기록이 정해져요. 다른 참가자까지 달리고 나면 최종 순위를 확인해요.",
      action: "결승선 통과 → 기록과 순위 확인",
    },
  ],
  host: [
    commonHost,
    {
      title: "모두 가로로 돌렸는지 확인해요",
      body: `모두 가로 화면으로 준비하면 게임을 시작해요. ${RACE_COUNTDOWN_SECONDS}초 뒤 모든 줄이 동시에 출발하고, 주행 거리는 모두 같아요.`,
      action: "가로 화면과 준비 인원 확인 → 게임 시작",
    },
    {
      title: "순위표를 함께 봐요",
      body: "모두 완주하거나 제한 시간이 지나면 순위가 확정돼요. 결과 카드를 저장하거나 같은 멤버로 다시 달릴 수 있어요.",
      action: "최종 순위 확인 → 결과 카드 저장 또는 다시 도전",
    },
  ],
  finish: "완주 시간이 같으면 공동 순위예요. 제한 시간 안에 완주하지 못하면 순위에서 제외돼요.",
  tips: [
    "가속판을 지나면 다음 파란 가속판이 어느 쪽에 있는지 살펴보세요.",
    "게임방에서는 화면을 세로로 돌려도 시간이 흘러요. 출발 전에 회전 잠금을 해제하세요.",
  ],
  questions: [
    {
      question: "친구와 같이 달리려면 어떻게 하나요?",
      answer:
        "한 명이 방을 만들고 나머지는 각자 휴대폰으로 QR 코드나 링크를 열어요. 호스트도 ‘플레이어로 참가’를 누를 수 있어요. 참가자가 2명 이상이면 함께 달릴 수 있어요.",
    },
  ],
};
const clocktowerTutorial: GameTutorialCopy = {
  title: CLOCKTOWER_TITLE,
  summary: "구슬이 톱니바퀴, 무게 시소, 뒤집히는 바가지를 지나 결승점까지 달려요.",
  goal: "설정한 규칙(1등 당첨, 꼴등 당첨, 상위/하위 N명, 전체 순위)에 따라 최종 순위를 정해요.",
  facts: [
    "게임방 2~30명, 추첨 항목 최대 100개",
    "3종 코스, 막판 슬로모션",
    "비로그인 1폰 즉시 실행 지원",
  ],
  player: [
    {
      title: "내 구슬 색깔을 확인해요",
      body: "참가자나 직접 입력한 항목마다 구슬 하나가 시계탑 꼭대기에서 출발해요. 게임방에서 내 구슬은 밝은 파란색 테두리로 표시돼요.",
      action: "닉네임 저장 → 준비 완료 → 내 구슬 확인",
    },
    {
      title: "연쇄 기계장치를 관전해요",
      body: "맞물려 도는 톱니바퀴, 무게에 따라 반동으로 구슬을 날리는 시소, 가득 차면 와르르 쏟아지는 틸트 바가지, 위로 복귀시키는 바람 리프트까지 막판 역전을 지켜봐요.",
      action: "카메라 시점 전환(자동, 선두, 꼴등, 전체 탑)으로 자유롭게 관전",
    },
    {
      title: "슬로모션 피니시와 결과 공유",
      body: "결정적인 구슬이 결승 게이트에 다가오면 자동으로 슬로모션이 걸려요. 결과가 확정되면 9:16 결과 카드로 저장하거나 같은 멤버로 바로 다음 게임을 이어가요.",
      action: "최종 순위 확인 → 결과 공유 또는 다음 게임 바로 시작",
    },
  ],
  host: [
    commonHost,
    waitForReady,
    {
      title: "당첨 규칙과 코스를 골라요",
      body: "1등 당첨(메뉴, 우승), 꼴등 당첨(벌칙, 술값), N명 뽑기, 전체 순위표 중 원하는 규칙을 정하고 방 멤버 또는 직접 입력한 룰렛 항목으로 시작할 수 있어요.",
      action: "당첨 규칙, 코스 선택 → 게임 시작",
    },
    {
      title: "모두 같은 시드로 동시 관전해요",
      body: "서버가 발급한 동일 시드로 모든 참가자의 휴대폰에서 똑같은 물리 장면이 재생돼요. 빠르게 결과를 보고 싶으면 ‘결과 바로 보기’를 누를 수 있어요.",
      action: "관전 완료 → 결과 확정 → 같은 멤버로 다시 굴리기 또는 게임 전환",
    },
  ],
  finish: "모든 구슬이 결승 게이트를 통과하면 당첨자와 전체 순위표가 확정돼요.",
  tips: [
    "술값, 커피 내기나 벌칙자 뽑기에는 ‘꼴등 당첨’이 막판까지 긴장감이 가장 커요.",
    "방 열기 없이 폰 하나로 바로 돌리고 싶다면 ‘로그인 없이 1폰으로 바로 돌리기’를 눌러보세요.",
    "‘혼돈의 기어’ 코스는 더블 시소와 양쪽 바람 리프트 때문에 역전이 가장 많이 나와요.",
  ],
  questions: [
    {
      question: "구슬이 기계장치에 끼어 영원히 안 떨어지면 어떡하나요?",
      answer:
        "바가지는 일정 시간이 지나면 자동으로 뒤집히고, 멈춘 구슬에는 자동 탈출 반동이 작동해 모든 구슬이 반드시 완주해요.",
    },
    {
      question: "참가자 이름 대신 벌칙이나 점심 메뉴를 넣을 수 있나요?",
      answer:
        "게임방에서 ‘룰렛 항목 직접 입력’을 고르거나 1폰 추첨 화면에 이름, 메뉴, 벌칙을 입력하세요. 한 번에 2~100개를 추첨할 수 있어요.",
    },
  ],
};
export function getGameTutorial(
  game: TutorialGame,
  mode?: WordMode,
  revealLiar?: boolean,
  /** The chosen mode of the game, so the walkthrough explains only that mode. */
  variant?: string,
): GameTutorialCopy {
  if (game === "clocktower") return clocktowerTutorial;
  if (game === "foley") return foleyTutorial;
  if (game === "secret-mission") return secretMissionTutorial;
  if (game === "witness") return witnessTutorial;
  if (game === "ice-brawl") return iceBrawlTutorial;
  if (game === "racing") return racingTutorial;
  if (game === "snap-pang") return snapPang;
  if (game === "mafia") return mafiaTutorial;
  if (game === "drawing" || game === "clue") return creativeTutorial(game, variant);
  if (game === "temperature") return temperatureTutorial(variant);
  if (game === "toast") return toastTutorial(variant);
  if (game === "mbti-intro") return intro;
  if (game === "auction") return auction;
  if (game === "lobby") return lobby;
  const legacy = game === "mbti";
  const subject = legacy ? "MBTI" : "제시어";
  const assignment = legacy
    ? `대부분 같은 MBTI를, 한 명만 다른 MBTI를 받아요. ${revealLiar === undefined ? "방의 설정에 따라 라이어의 정체를 알려주거나 숨겨요." : revealLiar ? "라이어에게 자신의 정체를 알려줘요." : "제시된 MBTI만 보고 연기하며, 라이어 여부는 미리 알려주지 않아요."} 실제 본인 MBTI가 아닌 게임에서 받은 성향을 연기해요.`
    : mode === undefined
      ? "기본 라이어는 제시어 없이 정체만 받아요. 다른 제시어 모드에서는 한 명이 다른 제시어를 받으며 정체 공개 여부도 달라요. 입장 후 게임 화면의 모드 안내와 내 카드를 확인해주세요."
      : mode === "classic"
        ? "일반 참가자는 같은 제시어를 받아요. 라이어 한 명은 제시어 없이 본인이 라이어라는 사실만 알아요."
        : `대부분 같은 제시어를, 한 명만 같은 카테고리의 다른 제시어를 받아요. ${mode === "undercover" ? "라이어 여부를 알려주지 않으니 모두 자신이 받은 제시어를 자연스럽게 설명해요." : "다른 제시어를 받은 사람에게 라이어라는 사실도 알려줘요."}`;
  return {
    title: legacy ? "MBTI 위장 게임" : "제시어 라이어 게임",
    summary: legacy
      ? "같은 MBTI를 연기하는 사람들 사이에서 다른 한 명을 찾아요."
      : "설명을 듣고, 다른 사람들과 섞여 있는 라이어 한 명을 찾아요.",
    goal: `참가자는 라이어를 찾아내고, 라이어는 들킨 뒤에도 다른 참가자들이 받은 공통 ${subject}를 맞히면 승리해요.`,
    facts: ["참가자 3~30명", "차례당 30초", "탈락 없이 함께"],
    player: [
      {
        title: `나만의 ${subject} 카드를 확인해요`,
        body: `닉네임을 저장하고 준비한 뒤 게임이 시작되면 비공개 카드를 열어요. ${assignment}`,
        action: legacy
          ? "닉네임 저장 → 준비 완료 → 제시어 확인"
          : "닉네임 저장 → 준비 완료 → 제시어 확인",
      },
      {
        title: legacy ? "상황에 맞게 성향을 연기해요" : "내 제시어를 직접 말하지 않고 설명해요",
        body: legacy
          ? "모두에게 같은 상황이 나와요. 내 차례의 30초 동안 받은 MBTI를 떠올리며 반응을 말하거나 연기해요. 다른 사람들의 반응도 관찰해요."
          : "내 차례의 30초 동안 제시어의 특징이나 경험을 이야기해요. 제시어 이름은 직접 말하지 않아요. 라이어라면 다른 사람들의 설명을 듣고 자연스럽게 섞여보세요.",
        action: "내 차례에 30초 설명 → 다른 사람의 설명 듣기",
      },
      {
        title: "의심되는 한 명을 고르거나 기권해요",
        body: "모든 사람의 설명이 끝나면 자신을 제외한 한 명을 선택해 제출하거나 기권해요. 처음 시작한 전체 인원의 과반수가 같은 사람을 지목해야 확정해요. 6명이 시작했다면 기권이 있어도 4표가 필요해요.",
        action: "참가자 선택 → 선택한 사람에게 투표 / 기권하기",
      },
      {
        title: "잘못 지목해도 탈락하지 않아요",
        body: `과반수가 없거나 일반 참가자를 지목하면 누구도 탈락하지 않아요. 진행자가 다음 설명을 열면 같은 ${subject} 배정으로 다시 설명하고 투표해요. 라이어를 지목하면 마지막 추리로 넘어가요.`,
        action: "집계 결과 확인 → 다음 설명 또는 라이어의 마지막 추리",
      },
      {
        title: "라이어가 공통 정답을 마지막으로 맞혀요",
        body: `라이어만 마지막 추리를 한 번 제출해요. 자신의 다른 ${subject}가 아니라 일반 참가자들이 받은 공통 ${subject}를 맞혀야 해요. 맞히면 라이어 승리, 틀리면 일반 참가자들이 승리해요.`,
        action: legacy
          ? "라이어: 공통 MBTI 선택 → 마지막 추리 제출"
          : "라이어: 공통 제시어 입력 → 마지막 추리 제출",
      },
    ],
    host: [
      commonHost,
      {
        ...waitForReady,
        body: `최소 3명이 모두 닉네임과 준비를 마쳐야 해요. ${assignment} 각자 자기에게 배정된 카드만 미리 볼 수 있어요.`,
      },
      {
        title: "설명 순서와 비공개 투표를 안내해요",
        body: "한 사람당 30초씩 설명하고 전원의 차례가 끝나면 투표해요. 모두 제출하면 자동 집계돼요. 미투표자가 있다면 확인 후 현재 표로 집계할 수 있고, 미투표는 기권 처리돼요.",
        action: "게임 시작 → 설명 순서 확인 → 전원 투표 또는 현재 표로 집계하기",
      },
      {
        title: "집계에 따라 다음 설명이나 마지막 추리로 진행해요",
        body: `과반수 미달, 잘못 지목이면 다음 설명으로 이어가요. 라이어를 찾았다면 공통 ${subject}를 말하지 말고 라이어의 마지막 추리를 기다려요. 결과 후 다음 라운드 준비로 새 배정을 시작할 수 있어요.`,
        action: legacy
          ? "다음 상황 시작 또는 마지막 추리 기다리기 → 승패 확인"
          : "다음 설명 시작 또는 마지막 추리 기다리기 → 승패 확인",
      },
    ],
    finish: `라이어 발견 → 라이어가 공통 ${subject}를 맞히면 라이어 승리, 틀리면 참가자 승리`,
    tips: [
      "카드를 다른 사람에게 보여주지 마세요. 다른 사람의 카드 내용은 결과 공개 전까지 확인할 수 없어요.",
      "기권표를 제외한 인원이 아닌, 처음 시작한 전체 인원의 과반수로 계산해요.",
      "라이어를 찾은 뒤에도 일반 참가자들은 공통 정답을 말하지 마세요.",
    ],
    questions: [
      {
        question: "표가 가장 많은 사람을 무조건 확인하나요?",
        answer:
          "아니요. 최다 득표만으로는 부족해요. 시작 인원의 절반을 넘어야 해요. 6명 중 3표는 미달, 4표부터 지목을 확정해요.",
      },
      {
        question: "틀린 사람을 지목하면 그 사람은 탈락하나요?",
        answer: `아니요. 같은 멤버와 같은 ${subject}로 다음 설명, 투표를 진행해요.`,
      },
      {
        question: "라이어는 마지막에 무엇을 맞히나요?",
        answer: `일반 참가자들이 받은 공통 ${subject}를 맞혀요. 라이어 자신에게 주어진 다른 ${subject}를 답하는 것이 아니에요.`,
      },
    ],
  };
}
