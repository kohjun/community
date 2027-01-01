import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountNavigation, PolicyNavigation } from "../src/components/detail-navigation";
import { ExampleGallery } from "../src/components/example-gallery";
import { EventOptions } from "../src/components/event-options";
import { EXAMPLES } from "../src/demo/showcase";
import { SUPPORT_CATEGORIES } from "../src/domain/safety";

test("policy navigation links to all four documents and marks the current one", () => {
  const pages = ["terms", "community", "privacy", "refunds"] as const;
  for (const active of pages) {
    const html = renderToStaticMarkup(createElement(PolicyNavigation, { active }));
    const links = html.match(/<a [^>]+>/g) ?? [];
    assert.equal(links.length, pages.length);
    assert.equal(links.filter((link) => link.includes('aria-current="page"')).length, 1);
    for (const key of pages) {
      const link: string | undefined = links.find((entry) =>
        entry.includes('href="/policies/' + key + '"'),
      );
      assert.ok(link);
      assert.equal(link.includes('aria-current="page"'), key === active);
    }
  }
});

test("account navigation keeps help available and hides appeals for closed accounts", () => {
  const settings = (closed: boolean) =>
    renderToStaticMarkup(createElement(AccountNavigation, { active: "account", closed }));
  assert.match(settings(false), /href="\/settings\/appeals"/);
  assert.doesNotMatch(settings(true), /href="\/settings\/appeals"/);
  assert.match(settings(true), /href="\/support\/inbox"/);
});

test("the selected support option has the same native form value as the previous select", () => {
  const html = renderToStaticMarkup(
    createElement(EventOptions, {
      label: "문의 종류",
      name: "category",
      options: Object.entries(SUPPORT_CATEGORIES),
      value: "account",
    }),
  );
  const inputs = html.match(/<input [^>]+>/g) ?? [];
  assert.equal(inputs.length, Object.keys(SUPPORT_CATEGORIES).length);
  assert.equal(inputs.filter((tag) => tag.includes("checked")).length, 1);
  for (const key of Object.keys(SUPPORT_CATEGORIES)) {
    const input = inputs.find((tag) => tag.includes('value="' + key + '"'));
    assert.ok(input);
    assert.match(input, /type="radio"/);
    assert.match(input, /name="category"/);
    assert.equal(input.includes("checked"), key === "account");
  }
});

test("related examples exclude the open detail while list pages retain all links", () => {
  for (const kind of ["event", "lightning", "player"] as const) {
    const currentId = EXAMPLES[kind][0]!.id;
    const list = renderToStaticMarkup(createElement(ExampleGallery, { kind }));
    const related = renderToStaticMarkup(createElement(ExampleGallery, { kind, currentId }));
    for (const { id } of EXAMPLES[kind]) {
      const href = 'href="/examples/' + kind + "/" + id + '"';
      assert.ok(list.includes(href));
      assert.equal(related.includes(href), id !== currentId);
      if (kind !== "player") {
        const image = `src="/images/examples/${id}.webp"`;
        assert.ok(list.includes(image));
        assert.equal(related.includes(image), id !== currentId);
      }
    }
  }
});
