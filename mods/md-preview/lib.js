// Pure helpers for md-preview (no herdr imports, so tests run in plain node).

export const MD_RE = /\.(md|markdown|mdx)$/i;

export function dirOf(path) {
  const i = path.lastIndexOf("/");
  return i <= 0 ? "/" : path.slice(0, i);
}

export function baseName(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** /Users/me/x → ~/x */
export function tildePath(path, home) {
  if (home && (path === home || path.startsWith(home + "/"))) return "~" + path.slice(home.length);
  return path;
}

/** Join and normalize a relative path against a folder (handles . and ..). */
export function joinPath(dir, rel) {
  const parts = (rel.startsWith("/") ? rel : `${dir}/${rel}`).split("/");
  const out = [];
  for (const p of parts) {
    if (p === "" || p === ".") continue;
    if (p === "..") out.pop();
    else out.push(p);
  }
  return "/" + out.join("/");
}

/**
 * What a click on a link inside the rendered document should do.
 *   { kind: "md", path }   another markdown file: show it in this window
 *   { kind: "file", path } another local file: hand it to the system opener
 *   { kind: "url", url }   http(s), mailto, …: hand it to the system opener
 *   { kind: "anchor" }     #heading in the same file: nothing to do
 */
export function resolveLink(fromFile, url, home) {
  const raw = String(url ?? "").trim();
  if (!raw || raw.startsWith("#")) return { kind: "anchor" };
  if (/^file:\/\//i.test(raw)) {
    let p;
    try {
      p = decodeURIComponent(new URL(raw).pathname);
    } catch {
      return { kind: "url", url: raw };
    }
    return MD_RE.test(p) ? { kind: "md", path: p } : { kind: "file", path: p };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return { kind: "url", url: raw };
  let rel = raw.replace(/[?#].*$/, "");
  try {
    rel = decodeURIComponent(rel);
  } catch {}
  // Drop a :line or :line:col suffix that agents often add to paths.
  rel = rel.replace(/:\d+(?::\d+)?$/, "");
  if (rel.startsWith("~/") && home) rel = home + rel.slice(1);
  const path = joinPath(dirOf(fromFile), rel);
  return MD_RE.test(path) ? { kind: "md", path } : { kind: "file", path };
}

/** Web and mail links only. Other schemes (and local files) are never handed to `open`, so a
 *  link in a document can't launch an app or script. */
export function isSafeUrl(url) {
  return /^(https?:\/\/|mailto:)/i.test(String(url ?? ""));
}

// ── Code blocks drawn on a cell grid ─────────────────────────────────────────
// TextView draws code in a monospace font, but CJK, ①, ★, → come from fallback fonts whose
// widths aren't exactly 1 or 2 columns, so ASCII-art diagrams drift. Blocks with any
// non-ASCII character are drawn like a terminal instead: every character gets 1 or 2 cells.

/** East Asian Wide / Fullwidth code points (what terminals draw 2 cells wide). Ambiguous ones
 *  such as ①, ★, →, ─ count as 1, as in terminals. */
export function isWide(cp) {
  return (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3041 && cp <= 0x33ff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xa000 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1f64f) ||
    (cp >= 0x1f900 && cp <= 0x1f9ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

/** One code line as boxes: { text, cells }. Spaces become empty boxes; each wide character is
 *  its own 2-cell box; runs of other characters share one box. Tabs go to the next stop of 4. */
export function cellRuns(line) {
  const runs = [];
  let col = 0;
  let cur = null; // { text, cells, kind: "space" | "narrow" }
  const flush = () => {
    if (cur) runs.push({ text: cur.kind === "space" ? "" : cur.text, cells: cur.cells });
    cur = null;
  };
  for (const ch of line) {
    const cp = ch.codePointAt(0);
    if (ch === "\t" || ch === " ") {
      const n = ch === "\t" ? 4 - (col % 4) : 1;
      if (cur?.kind !== "space") (flush(), (cur = { text: "", cells: 0, kind: "space" }));
      cur.cells += n;
      col += n;
    } else if (isWide(cp)) {
      flush();
      runs.push({ text: ch, cells: 2 });
      col += 2;
    } else {
      if (cur?.kind !== "narrow") (flush(), (cur = { text: "", cells: 0, kind: "narrow" }));
      cur.text += ch;
      cur.cells += 1;
      col += 1;
    }
  }
  flush();
  return runs;
}

/**
 * Split Markdown into prose and fenced code blocks (``` or ~~~, up to 3 spaces in).
 *   { kind: "md", text } | { kind: "code", lang, lines, fenced }
 * `fenced` is the block's original text, for handing it back to TextView. An unclosed fence
 * runs to the end, as in CommonMark.
 */
export function splitMarkdown(text) {
  const out = [];
  let prose = [];
  let code = null; // { mark, lang, lines, raw }
  const pushProse = () => {
    if (prose.length) out.push({ kind: "md", text: prose.join("\n") });
    prose = [];
  };
  for (const line of text.split("\n")) {
    if (code) {
      const close = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === code.mark[0] && close[1].length >= code.mark.length) {
        code.raw.push(line);
        out.push({ kind: "code", lang: code.lang, lines: code.lines, fenced: code.raw.join("\n") });
        code = null;
      } else {
        code.lines.push(line);
        code.raw.push(line);
      }
      continue;
    }
    const open = line.match(/^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)/);
    if (open && !(open[1][0] === "`" && line.slice(line.indexOf(open[1]) + open[1].length).includes("`"))) {
      pushProse();
      code = { mark: open[1], lang: open[2] ?? "", lines: [], raw: [line] };
      continue;
    }
    prose.push(line);
  }
  if (code) out.push({ kind: "code", lang: code.lang, lines: code.lines, fenced: code.raw.join("\n") });
  pushProse();
  return out;
}

/** Whether a code block needs the cell grid (any non-ASCII character). */
export function needsGrid(lines) {
  return lines.some((l) => /[^\x00-\x7f]/.test(l));
}
