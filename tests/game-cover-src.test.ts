import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { GAME_CATALOG } from "../src/domain/game-catalog";
import { gameCoverRevisions, gameCoverSrc } from "../src/lib/game-cover-src";

test("revised covers have fresh cache keys and unrelated games keep their existing URLs", async () => {
  for (const { id } of GAME_CATALOG) {
    const path = `/images/game-covers/${id}.webp`;
    if (!gameCoverRevisions[id]) {
      assert.equal(gameCoverSrc(id), path);
      continue;
    }
    const bytes = await readFile(`public${path}`);
    const revision = createHash("sha256").update(bytes).digest("hex").slice(0, 8);
    assert.equal(gameCoverSrc(id), `${path}?v=${revision}`);
  }
  assert.equal(gameCoverSrc("racing"), "/images/game-covers/racing.webp");
});
