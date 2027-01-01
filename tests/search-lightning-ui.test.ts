import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  LightningCategoryPicker,
  type LightningCategoryPickerProps,
} from "../src/components/lightning-category-picker";
import { SearchPopularCard } from "../src/components/search-popular-card";
import { LIGHTNING_CATEGORIES } from "../src/domain/lightning-categories";
import { buildSearchSuggestions, FALLBACK_SEARCH_SUGGESTIONS } from "../src/domain/search-trends";

function picker(
  value: LightningCategoryPickerProps["value"],
  variant: "browse" | "form" = "browse",
) {
  return renderToStaticMarkup(
    createElement(LightningCategoryPicker, { value, variant, onChange() {} }),
  );
}

test("lightning browsing starts with all activities plus five categories and a disclosure", () => {
  const html = picker("");
  assert.equal(html.match(/class="lightning-category-tile"/g)?.length, 6);
  assert.equal(html.match(/ui-segments/g)?.length, 1);
  assert.match(html, /data-segment-layout="grid"/);
  assert.match(html, /전체 활동/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /더보기/);
  for (const [index, category] of LIGHTNING_CATEGORIES.entries()) {
    assert.equal(html.includes(category.name), index < 5);
  }
});

test("a direct link to any category keeps its selection visible without adding an extra tile", () => {
  for (const { slug, name } of LIGHTNING_CATEGORIES) {
    const html = picker(slug);
    assert.equal(html.match(/class="lightning-category-tile"/g)?.length, 6);
    assert.match(html, /전체 활동/);
    assert.equal(html.match(/aria-pressed="true"/g)?.length, 1);
    assert.ok(html.split('aria-pressed="true"')[1]?.split("</button>")[0]?.includes(name));
  }
});

test("creating a lightning meetup retains every required radio option", () => {
  const html = picker("other", "form");
  assert.equal(html.match(/type="radio"/g)?.length, LIGHTNING_CATEGORIES.length);
  assert.equal(html.match(/ui-segments/g)?.length, 1);
  assert.doesNotMatch(html, /전체 활동|더보기/);
  assert.ok(html.includes('value="other"'));
});

test("popular search card ranks observed terms only and retains links to unified search", () => {
  const { popular } = buildSearchSuggestions([
    { keyword: "성수 모임" },
    { keyword: "보드게임" },
    { keyword: "보드게임" },
  ]);
  assert.equal(popular.length, 2);
  const html = renderToStaticMarkup(createElement(SearchPopularCard, { popular }));
  assert.match(html, /실시간 인기 검색어/);
  assert.match(html, /sl-search-rank is-top">1<\/span>/);
  assert.equal(html.match(/<li>/g)?.length, 2);
  const href = "/search?" + new URLSearchParams({ q: "성수 모임" }).toString();
  assert.ok(html.includes('href="' + href + '"'));
  assert.doesNotMatch(html, /커뮤니티 활동 기반|추천 검색어/);
});

test("no ranking is invented when activity data is empty or unavailable", () => {
  for (const data of [buildSearchSuggestions([]), FALLBACK_SEARCH_SUGGESTIONS]) {
    assert.deepEqual(data.popular, []);
    assert.ok(data.recommended.length > 0);
    assert.equal(data.placeholders[0]?.prompt, "설치 없는 3D 카메라 파티 게임 '스냅 팡 3D'");
    const html = renderToStaticMarkup(createElement(SearchPopularCard, { popular: data.popular }));
    assert.match(html, /아직 집계된 검색어가 없어요/);
    assert.doesNotMatch(html, /sl-search-rank|<li>|추천 검색어/);
  }
});
