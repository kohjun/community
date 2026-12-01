import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chromium } from "playwright";

const origin = new URL(process.env.SLIPER_GAME_QA_ORIGIN ?? "http://127.0.0.1:3000").origin;
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname));
const browser = await chromium.launch({ channel: "chrome", headless: true });

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin + "/games/clocktower", { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("button", { name: "전체 화면", exact: true }).click();
  await page.getByRole("button", { name: "전체 화면 닫기", exact: true }).click();
  const input = page.getByLabel(/이름 또는 룰렛 항목/);
  const preview = page.getByLabel("등록된 구슬 미리보기");
  const rule = page.getByLabel("당첨 규칙");
  const result = page.getByRole("region", { name: "추첨 결과" });
  const standings = page
    .getByRole("list", { name: "최종 순위", exact: true })
    .getByRole("listitem");
  const skip = page.getByRole("button", { name: "결과 바로 보기", exact: true });
  const original = Array.from({ length: 100 }, (_, i) => `항목${i + 1}`);
  original[0] = "사용자 🌙";
  await input.fill([...original, "101번째"].join("\n"));
  await preview.getByText("항목100", { exact: true }).waitFor();
  assert.equal(await preview.getByText("101번째", { exact: true }).count(), 0);
  await rule.selectOption("bottom-n");
  await page.getByLabel("선정 개수").selectOption("3");
  await page.getByRole("button", { name: "시계탑 드롭 시작!", exact: true }).click();

  const next = ["봄", "여름", "가을", "겨울"];
  await input.fill(next.join(", "));
  await preview.getByText("겨울", { exact: true }).waitFor();
  await rule.selectOption("first");
  await page.locator("summary").filter({ hasText: /^코스/ }).click();
  await page.getByRole("button", { name: /혼돈의 기어/ }).click();
  await skip.click();
  await result.waitFor({ timeout: 90_000 });
  const headline = await result.getByRole("heading").innerText();
  assert.match(headline, /하위 3명 당첨/);
  assert.match(await result.innerText(), /클래식 시계탑/);
  assert.equal(await standings.count(), 100);
  const originals = await standings.allTextContents();
  assert.equal(originals.filter((row) => row.includes("당첨")).length, 3);
  assert.ok(originals.slice(-3).every((row) => row.includes("당첨")));
  assert.ok(originals.some((row) => row.includes("사용자 🌙")));

  async function posterHash() {
    const started = page.waitForEvent("download");
    await result.getByRole("button", { name: "이미지 저장" }).click();
    const download = await started;
    const stream = await download.createReadStream();
    assert.ok(stream);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const png = Buffer.concat(chunks);
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1920);
    return createHash("sha256").update(png).digest("hex");
  }

  const firstPoster = await posterHash();
  await rule.selectOption("ranking");
  await page.getByRole("button", { name: /초고속 드롭/ }).click();
  assert.equal(await result.getByRole("heading").innerText(), headline);
  assert.deepEqual(await standings.allTextContents(), originals);
  assert.equal(await posterHash(), firstPoster);

  const repeat = result.getByRole("button", { name: "같은 설정으로 다시 추첨" });
  await repeat.click();
  await page.getByText(/\/100 골인/).waitFor();
  await skip.click();
  await result.waitFor({ timeout: 90_000 });
  assert.match(await result.getByRole("heading").innerText(), /하위 3명 당첨/);
  assert.equal(await standings.count(), 100);

  // Restart within the same task as the 100-entry fast-forward, before its next slice runs.
  await repeat.click();
  await skip.focus();
  await page.getByRole("button", { name: "이 설정으로 다시 추첨하기" }).evaluate((restart) => {
    const fastForward = document.activeElement;
    if (!(fastForward instanceof HTMLButtonElement)) throw new Error("Missing fast-forward button");
    fastForward.click();
    restart.click();
  });
  await page.getByText(/\/4 골인/).waitFor();
  await skip.click();
  await result.waitFor({ timeout: 90_000 });
  assert.match(await result.innerText(), /초고속 드롭/);
  assert.match(await result.getByRole("heading").innerText(), /전체 4순위 확정/);
  assert.equal(await standings.count(), 4);
  for (const name of next) await standings.getByText(name, { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS 100 entries, in-flight edits, saved result and PNG, replay, cancellation and next draw",
  );
} finally {
  await browser.close();
}
