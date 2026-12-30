import { test } from "node:test";
import assert from "node:assert/strict";
import { MD_RE, dirOf, baseName, tildePath, joinPath, resolveLink } from "../mods/md-preview/lib.js";

const F = "/Users/me/repo/docs/plan.md";
const H = "/Users/me";

test("path helpers", () => {
  assert.equal(dirOf(F), "/Users/me/repo/docs");
  assert.equal(dirOf("/a.md"), "/");
  assert.equal(baseName(F), "plan.md");
  assert.equal(tildePath(F, H), "~/repo/docs/plan.md");
  assert.equal(tildePath("/Users/meow/x.md", H), "/Users/meow/x.md");
  assert.equal(joinPath("/a/b", "../c/./d.md"), "/a/c/d.md");
  assert.equal(joinPath("/a/b", "/x/y.md"), "/x/y.md");
  assert.ok(MD_RE.test("README.MD") && MD_RE.test("a.markdown") && !MD_RE.test("a.mdl"));
});

test("resolveLink", () => {
  assert.deepEqual(resolveLink(F, "#goal", H), { kind: "anchor" });
  assert.deepEqual(resolveLink(F, "", H), { kind: "anchor" });
  assert.deepEqual(resolveLink(F, "https://x.dev/a", H), { kind: "url", url: "https://x.dev/a" });
  assert.deepEqual(resolveLink(F, "mailto:a@b.c", H), { kind: "url", url: "mailto:a@b.c" });
  assert.deepEqual(resolveLink(F, "../README.md#setup", H), { kind: "md", path: "/Users/me/repo/README.md" });
  assert.deepEqual(resolveLink(F, "notes/%E6%B8%AC%E8%A9%A6.md", H), { kind: "md", path: "/Users/me/repo/docs/notes/測試.md" });
  assert.deepEqual(resolveLink(F, "../src/main.go:42", H), { kind: "file", path: "/Users/me/repo/src/main.go" });
  assert.deepEqual(resolveLink(F, "~/x/y.md", H), { kind: "md", path: "/Users/me/x/y.md" });
  assert.deepEqual(resolveLink(F, "file:///tmp/a%20b.md", H), { kind: "md", path: "/tmp/a b.md" });
});

import { isWide, cellRuns, splitMarkdown, needsGrid } from "../mods/md-preview/lib.js";

test("isWide follows terminal widths", () => {
  for (const ch of "中文：、（）～ＡＢ한あ") assert.ok(isWide(ch.codePointAt(0)), ch);
  for (const ch of "a ①★→─│▼└") assert.ok(!isWide(ch.codePointAt(0)), ch);
});

test("cellRuns", () => {
  assert.deepEqual(cellRuns("  ▼ ── pkg：x"), [
    { text: "", cells: 2 }, { text: "▼", cells: 1 }, { text: "", cells: 1 }, { text: "──", cells: 1 * 2 },
    { text: "", cells: 1 }, { text: "pkg", cells: 3 }, { text: "：", cells: 2 }, { text: "x", cells: 1 },
  ]);
  assert.deepEqual(cellRuns("a\tb"), [{ text: "a", cells: 1 }, { text: "", cells: 3 }, { text: "b", cells: 1 }]);
  const total = (l) => cellRuns(l).reduce((n, r) => n + r.cells, 0);
  assert.equal(total("③ vault（x）"), 1 + 1 + 5 + 2 + 1 + 2);
  assert.deepEqual(cellRuns(""), []);
});

test("splitMarkdown", () => {
  const md = "# T\n\ntext\n\n```go\nfunc a() {}\n```\nafter\n~~~\n圖\n~~~\n";
  const s = splitMarkdown(md);
  assert.deepEqual(s.map((x) => x.kind), ["md", "code", "md", "code", "md"]);
  assert.equal(s[1].lang, "go");
  assert.deepEqual(s[1].lines, ["func a() {}"]);
  assert.equal(s[1].fenced, "```go\nfunc a() {}\n```");
  assert.deepEqual(s[3].lines, ["圖"]);
  assert.equal(s[2].text, "after");
  // a ``` that isn't a fence (inline code on one line) stays prose
  assert.deepEqual(splitMarkdown("``` x ``` y").map((x) => x.kind), ["md"]);
  // unclosed fence runs to the end
  const u = splitMarkdown("a\n```\nb\nc");
  assert.deepEqual(u[1].lines, ["b", "c"]);
  assert.ok(needsGrid(["ok", "中"]) && !needsGrid(["only ascii"]));
});

test("a CJK diagram: every line's right edge lands on the same cell", () => {
  const md = [
    "```",
    "Feed（主要）",
    "   │",
    "   ├──── 路徑 A：自己報價 ────┐",
    "   ① 取 snapshot              │",
    "   ② 過期檢查（天氣站）       │",
    "```",
  ].join("\n");
  const [block] = splitMarkdown(md);
  assert.ok(needsGrid(block.lines));
  const edge = (l) => cellRuns(l.slice(0, l.lastIndexOf("┐") + 1 || l.lastIndexOf("│") + 1)).reduce((n, r) => n + r.cells, 0);
  const edges = block.lines.slice(2).map(edge);
  assert.deepEqual(new Set(edges).size, 1, `edges ${edges}`);
});

import { isSafeUrl } from "../mods/md-preview/lib.js";

test("isSafeUrl: only web and mail links reach `open`", () => {
  for (const u of ["https://x.dev", "http://a.b/c", "mailto:a@b.c", "HTTPS://X"]) assert.ok(isSafeUrl(u), u);
  for (const u of ["file:///Applications/Calculator.app", "vscode://x", "javascript:alert(1)", "smb://host", "-a Calculator", "", null])
    assert.ok(!isSafeUrl(u), String(u));
});
