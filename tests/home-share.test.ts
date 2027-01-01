import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import {
  homePageMetadata,
  publicPageMetadata,
  SEARCH_PAGES,
} from "../src/domain/search-visibility";

const env = {
  NODE_ENV: "production",
  APP_ORIGIN: "https://sliper.kr",
  SLIPER_SEARCH_INDEXING_ENABLED: "true",
};

test("the bare homepage has one absolute, publicly served 2:1 Sliper logo before any feed content", async () => {
  const home = homePageMetadata({}, env);
  const page = publicPageMetadata("/", false, env);
  const image = {
    url: "https://sliper.kr/images/sliper-home-og-v1.png",
    width: 1200,
    height: 600,
    type: "image/png",
    alt: "슬리퍼 공식 로고",
  };
  assert.deepEqual(home, { ...page, openGraph: { ...page.openGraph, images: [image] } });
  const png = await sharp(join("public", new URL(image.url).pathname)).metadata();
  assert.equal(png.format, "png");
  assert.equal(png.width, image.width);
  assert.equal(png.height, image.height);
  assert.equal(png.hasAlpha, false);
});

test("home branding does not affect other routes, filtered feeds, personal views or nonpublic environments", () => {
  for (const { path } of SEARCH_PAGES.filter(({ path }) => path !== "/")) {
    assert.equal(publicPageMetadata(path, false, env).openGraph?.images, undefined);
  }
  assert.deepEqual(
    homePageMetadata({ category: "party" }, env),
    publicPageMetadata("/", false, env),
  );
  for (const params of [
    { view: "mine" },
    { view: "bookmarks" },
    { compose: "event" },
    { write: "" },
    { post: "story" },
  ]) {
    assert.deepEqual(homePageMetadata(params, env), { robots: { index: false, follow: false } });
  }
  for (const extra of [{ LOCAL_DATABASE: "1" }, { APP_ORIGIN: "https://secret:key@sliper.kr" }]) {
    assert.deepEqual(homePageMetadata({}, { ...env, ...extra }), {
      robots: { index: false, follow: false },
    });
  }
});
