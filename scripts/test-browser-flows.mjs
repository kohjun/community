import assert from "node:assert/strict";
import http from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { chromium } from "playwright";
const inert = {
  "@sentry/nextjs":
    "export function getClient(){return undefined} export function init(){} export function withScope(){} export function captureException(){}",
  "participation-shell":
    "export function ParticipationShell({children}){return <main>{children}</main>}",
  "event-private-contact": "export function EventPrivateContact(){return null}",
  "admission-ticket": "export function AdmissionTicket(){return null}",
  "record-discovery": "export function RecordBacklink(){return null}",
  "verified-event-reviews": "export function VerifiedEventReviews(){return null}",
  "refund-panel": "export function RefundPanel(){return null}",
  "event-lifecycle-panel": "export function EventLifecyclePanel(){return null}",
  "event-location-field": "export function EventLocationField(){return null}",
  "rich-post-editor": `import React,{forwardRef,useEffect,useImperativeHandle} from 'react';
    export const RichPostEditor=forwardRef(function Editor(props,ref){
      const doc=text=>({version:1,type:'doc',content:[{type:'paragraph',content:text?[{type:'text',text}]:[]}]});
      useImperativeHandle(ref,()=>({insertTemplate:text=>props.onChange(doc(text),props.images,props.videos)}));
      useEffect(()=>{props.onChange(doc(props.body),props.images,props.videos)},[]);
      return <textarea aria-label="검증 본문" defaultValue={props.body} onChange={e=>props.onChange(doc(e.target.value),props.images,props.videos)}/>;
    });`,
};
const bundle = await build({
  entryPoints: ["tests/browser/priority-fixture.tsx"],
  outfile: "fixture.js",
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  jsx: "automatic",
  define: { "process.env": "{}", "process.env.NODE_ENV": '"test"' },
  plugins: [
    {
      name: "irrelevant-fixture-boundaries",
      setup(builder) {
        builder.onResolve({ filter: /^(next\/(link|navigation)|@sentry\/nextjs)$/ }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        builder.onResolve({ filter: /^\.\// }, (args) => {
          const key = args.path.slice(2);
          if (inert[key]) return { path: key, namespace: "fixture" };
        });
        builder.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
          loader: "tsx",
          resolveDir: process.cwd(),
          contents:
            args.path === "next/link"
              ? `export default function Link({href,children,...props}){return <a {...props} href={href}>{children}</a>}`
              : args.path === "next/navigation"
                ? `export function usePathname(){return location.pathname} export function useRouter(){return {push:href=>location.assign(href),refresh(){}}}`
                : inert[args.path],
        }));
      },
    },
  ],
});
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).text;
const css = bundle.outputFiles.find((file) => file.path.endsWith(".css")).text;
const server = http.createServer((request, response) => {
  response.setHeader("Cache-Control", "no-store");
  if (request.url.startsWith("/fixture.js")) {
    response.setHeader("Content-Type", "text/javascript");
    response.end(js);
    return;
  }
  if (request.url.startsWith("/fixture.css")) {
    response.setHeader("Content-Type", "text/css");
    response.end(css);
    return;
  }
  response.setHeader("Content-Type", "text/html;charset=utf-8");
  response.end(
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><body><div id="root"></div><script src="/fixture.js"></script></body></html>',
  );
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port,
  results = [];
const channel = process.env.SLIPER_BROWSER_CHANNEL ?? "chrome";
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } }),
      page = await context.newPage(),
      errors = [];
    let phase = "waiting";
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const initial = {
      postId: "11111111-1111-4111-8111-111111111111",
      title: "브라우저 검증 번개",
      location: "테스트 장소",
      eventDate: null,
      externalUrl: null,
      isOwner: false,
      canManage: false,
      publicProfileId: null,
      canApply: true,
      applicantProfile: { nickname: "검증회원", phoneNumber: "01000000000", ready: true },
      application: null,
      config: {
        open: true,
        capacity: 1,
        occupied: 1,
        amountKRW: 0,
        approvalMode: "manual",
        startsAt: null,
        endsAt: null,
        refundPolicy: "sliper-v1",
        questions: [],
        questionnaireVersion: "",
        meetupType: "lightning",
      },
    };
    await context.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (route.request().method() !== "GET")
        throw Error("Unexpected mutation request in read-only browser fixture");
      if (path.includes("/growth/waitlist/")) {
        const offered = phase === "offered";
        await route.fulfill({
          json: {
            ok: true,
            data: {
              available: true,
              full: true,
              state: offered ? "offered" : "waiting",
              position: 1,
              offerUntil: offered ? new Date(Date.now() + 2500).toISOString() : null,
            },
          },
        });
        return;
      }
      if (path.startsWith("/api/participation/events/")) {
        await route.fulfill({
          json: {
            ok: true,
            data: {
              ...initial,
              config: { ...initial.config, occupied: phase === "offered" ? 0 : 1 },
            },
          },
        });
        return;
      }
      throw Error("Unexpected fixture API path: " + path);
    });
    await page.goto(origin + "/?scenario=waitlist");
    await page.getByText(/내 대기 순서/).waitFor();
    const submit = page.getByRole("button", { name: "참가 요청 보내기", exact: true });
    assert.equal(await submit.count(), 0);
    phase = "offered";
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await submit.waitFor();
    await submit.waitFor({ state: "hidden", timeout: 6500 });
    results.push({ width, scenario: "waitlist-offer-and-expiry", passed: true });
    await page.goto(origin + "/players?scenario=login&tab=crews#intro");
    const link = page.getByRole("link", { name: "로그인 후 계속" });
    await page.waitForFunction(() =>
      document.querySelector("a")?.href.includes("returnTo=%2Fplayers"),
    );
    const href = await link.getAttribute("href");
    assert.equal(
      new URL(href, origin).searchParams.get("returnTo"),
      "/players?scenario=login&tab=crews#intro",
    );
    results.push({ width, scenario: "login-destination", passed: true });
    let confirmations = 0;
    page.on("dialog", async (dialog) => {
      confirmations++;
      await dialog.dismiss();
    });
    await page.goto(origin + "/?scenario=draft");
    await page.getByRole("button", { name: "글쓰기 열기" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    const title = dialog.getByRole("textbox", { name: /제목/ });
    await title.fill("사라지면 안 되는 초안");
    await page.keyboard.press("Escape");
    const resume = dialog.getByRole("button", { name: "계속 작성하기", exact: true });
    await resume.waitFor();
    assert.equal(await dialog.count(), 1);
    assert.equal(await title.isVisible(), false);
    assert.equal(await resume.evaluate((button) => document.activeElement === button), true);
    await resume.click();
    await title.waitFor();
    assert.equal(await title.inputValue(), "사라지면 안 되는 초안");
    await dialog.getByRole("button", { name: "닫기", exact: true }).click();
    await dialog.getByRole("button", { name: "버리고 닫기", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(confirmations, 0);
    await page.getByRole("button", { name: "글쓰기 열기" }).click();
    assert.equal(
      await page.getByRole("dialog").getByRole("textbox", { name: /제목/ }).inputValue(),
      "",
    );
    results.push({ width, scenario: "dirty-close-cancel-and-discard", passed: true });

    const selectOption = async (group, name) => {
      const option = group.getByRole("button", { name, exact: true });
      await option.click();
      assert.equal(await option.getAttribute("aria-pressed"), "true");
      assert.equal(await group.locator('[aria-pressed="true"]').count(), 1);
    };
    const editorMode = dialog.getByRole("group", { name: "글 편집 모드" });
    const body = dialog.getByRole("textbox", { name: "검증 본문" });
    await body.fill("미리보기 후에도 보존할 내용");
    await selectOption(editorMode, "미리보기");
    await dialog.locator(".rich-editor-preview").waitFor({ state: "visible" });
    await selectOption(editorMode, "작성");
    assert.equal(await body.inputValue(), "미리보기 후에도 보존할 내용");
    const discard = async () => {
      await dialog.getByRole("button", { name: "닫기", exact: true }).click();
      await dialog.getByRole("button", { name: "버리고 닫기", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
    };
    await discard();
    results.push({ width, scenario: "write-preview-and-continue", passed: true });

    await page.goto(origin + "/?scenario=recruit");
    await page.getByRole("button", { name: "글쓰기 열기" }).click();
    await selectOption(dialog.getByRole("group", { name: /행사 분위기/ }), "여행");
    const fee = dialog.getByRole("group", { name: /참가비/ });
    await selectOption(fee, "유료");
    const feeField = dialog.getByRole("textbox", { name: "참가비 안내" });
    await feeField.waitFor({ state: "visible" });
    await selectOption(fee, "무료");
    await feeField.waitFor({ state: "hidden" });
    const contact = dialog.getByRole("group", { name: /문의 방법/ });
    await selectOption(contact, "댓글로 문의해주세요");
    await selectOption(contact, "신청 페이지에서 문의해주세요");
    const contactField = dialog.getByRole("textbox", { name: "문의 방법 직접 입력" });
    assert.equal(await contactField.inputValue(), "신청 페이지에서 문의해주세요");
    await contactField.fill("직접 작성한 문의 방법");
    assert.equal(await contact.locator('[aria-pressed="true"]').count(), 0);
    await discard();
    results.push({ width, scenario: "recruitment-single-choice-controls", passed: true });
    await page.goto(origin + "/?scenario=row");
    const row = page.getByRole("article");
    const excerpt = row.getByText("목록 미리보기");
    await excerpt.waitFor();
    const area = await excerpt.boundingBox();
    await page.mouse.click(area.x + area.width / 2, area.y + area.height / 2);
    await page.locator("output").getByText("open").waitFor();
    for (const [name, action] of [
      ["목록 클릭 검증 좋아요", "like"],
      ["목록 클릭 검증 북마크", "save"],
      ["#모임", "모임"],
    ]) {
      await row.getByRole("button", { name, exact: true }).click();
      assert.equal(await page.locator("output").textContent(), action);
    }
    await row.getByRole("link", { name: "목록 클릭 검증" }).press("Enter");
    assert.equal(await page.locator("output").textContent(), "open");
    await row.getByRole("link", { name: /프로필 보기/ }).click({ trial: true });
    results.push({ width, scenario: "full-row-and-independent-actions", passed: true });
    assert.deepEqual(errors, []);
    await context.close();
  }
  await mkdir(".local", { recursive: true });
  await writeFile(
    ".local/priority-browser-results.json",
    JSON.stringify({ scope: "isolated-real-components", dataWrites: 0, results }, null, 2),
  );
  console.log(JSON.stringify({ scenarios: results.length, passed: results.length, dataWrites: 0 }));
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
