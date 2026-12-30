// md-preview: read a Markdown file in a window above the terminals.
//
// Opened by link.js when you Cmd-click a .md path in a terminal (props: { path }), or from the
// command palette ("Markdown preview", then pick a file). It is a Herdr dialog: centered over
// the terminals, and a click outside it or Esc closes it.
//
// Read only: it reads the file (and re-reads it every 2 s while the app is active, so a doc an
// agent is still writing stays current) and never writes. Links in the document: another .md
// opens here, http(s)/mailto open in the browser, other local files are shown in Finder.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, TextView, Editor, EditorState } from "gpui-base";
import { readTextFile, exec, home, theme, settings, props, closeOverlay, pickFiles, window, checking } from "herdr";
import { dirOf, baseName, tildePath, resolveLink, isSafeUrl, splitMarkdown, needsGrid, cellRuns } from "./lib.js";

const POLL_MS = 2000;
// The cell grid for code blocks with CJK: Menlo is on every Mac and its advance is 0.602 em.
// Every box gets an exact width from these, so columns line up whatever the glyph's own width.
// A whole-pixel cell matters: with 7.83 px cells each box snapped to pixels on its own and
// rows with more boxes drifted a few px.
const GRID_FONT = "Menlo";
const CELL = 8;
const GRID_SIZE = CELL / 0.602; // 13.29 px, so one Menlo character is exactly one cell
const GRID_LINE = 20;

export default class MdPreview extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.overlay = p.overlay ?? null;
    this.home = home();
    this.path = typeof p.path === "string" ? p.path : null;
    this.text = null; // file contents, or null while loading / missing
    this.error = null;
    this.mode = "preview"; // "preview" | "source"
    this.editor = null; // EditorState for the source view, made when it's needed
    this.history = []; // paths visited through links, for 上一頁
    this.copied = false;
    this.copiedBlock = null;
    this.segments = [];
    this.handle = cx.focus_handle();
    this.handle.focus(); // so Esc closes it right after the click; click a terminal to go back
    if (checking()) return;
    if (this.path) this.load(cx);
    cx.timer.every(POLL_MS, (cx) => {
      if (this.path && window()?.active !== false) this.load(cx, true);
    });
  }

  load(cx, quiet = false) {
    const path = this.path;
    cx.spawn(async (cx) => {
      let text = null;
      let error = null;
      try {
        text = await readTextFile(path);
        if (text == null) error = "找不到這個檔案（可能被移走或刪除了）";
      } catch (e) {
        error = `讀不到：${e?.message ?? e}`;
      }
      if (path !== this.path) return; // switched files meanwhile
      if (quiet && text === this.text && error === this.error) return;
      this.text = text;
      this.error = error;
      this.segments = text == null ? [] : splitMarkdown(text);
      if (this.mode === "source") this.makeEditor();
      cx.notify();
    });
  }

  makeEditor() {
    const t = theme();
    this.editor?.release?.();
    this.editor = EditorState.new({
      language: "markdown",
      value: this.text ?? "",
      readonly: true,
      font_family: settings().font_family ?? undefined,
      font_size: 12.5,
      syntax: { heading: t.ansi4, strong: t.foreground, emphasis: t.ansi3, code: t.ansi2, quote: t.dim, list: t.ansi5, link: t.ansi6 },
    });
    this.editor.set_soft_wrap?.(true);
  }

  show(path, cx, fromLink = true) {
    if (fromLink && this.path) this.history.push(this.path);
    this.path = path;
    this.text = null;
    this.error = null;
    if (this.mode === "source") this.mode = "preview";
    this.load(cx);
    cx.notify();
  }

  onLink(url, cx) {
    const r = resolveLink(this.path, url, this.home);
    if (r.kind === "anchor") return;
    if (r.kind === "md") return this.show(r.path, cx);
    // Never `open` a local file or an odd scheme from a document: a link to ./x.command or an
    // .app would run it. Web/mail links open in the browser; other files are shown in Finder.
    if (r.kind === "url") {
      if (isSafeUrl(r.url)) exec("open", [r.url], { timeout: 15000 });
      return;
    }
    exec("open", ["-R", r.path], { timeout: 15000 });
  }

  close() {
    if (this.overlay) closeOverlay(this.overlay);
  }

  /** A small header button. */
  button(id, label, onClick, active = false) {
    const t = theme();
    return div()
      .id(id)
      .flex_none()
      .px(8)
      .h(24)
      .flex()
      .items_center()
      .rounded(6)
      .text_size(12)
      .text_color(active ? t.foreground : t.muted)
      .bg(active ? t.raised : t.background)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => onClick(cx))
      .child(label);
  }

  header() {
    const t = theme();
    const name = this.path ? baseName(this.path) : "Markdown preview";
    const where = this.path ? tildePath(dirOf(this.path), this.home) : "";
    return h_flex()
      .flex_none()
      .h(44)
      .px(12)
      .gap(6)
      .items_center()
      .border_b_1()
      .border_color(t.border)
      .when(this.history.length > 0, (el) =>
        el.child(this.button("md-back", "←", (cx) => this.show(this.history.pop(), cx, false))),
      )
      .child(
        v_flex()
          .flex_1()
          .min_w(0)
          .child(div().text_size(13).font_semibold().text_color(t.foreground).truncate().child(name))
          .when(Boolean(where), (el) => el.child(div().text_size(11).text_color(t.dim).truncate().child(where))),
      )
      .when(Boolean(this.path), (el) =>
        el
          .child(this.button("md-preview", "預覽", (cx) => { this.mode = "preview"; cx.notify(); }, this.mode === "preview"))
          .child(this.button("md-source", "原始碼", (cx) => { this.mode = "source"; this.makeEditor(); cx.notify(); }, this.mode === "source"))
          .child(this.button("md-copy", this.copied ? "已複製" : "複製路徑", (cx) => {
            cx.write_to_clipboard(this.path);
            this.copied = true;
            cx.notify();
            cx.timer.after(1500, (cx) => { this.copied = false; cx.notify(); });
          }))
          .child(this.button("md-open", "用預設 App 開", () => exec("open", [this.path], { timeout: 15000 }))),
      )
      .child(this.button("md-close", "×", () => this.close()));
  }

  body() {
    const t = theme();
    if (!this.path) {
      return v_flex()
        .flex_1()
        .items_center()
        .justify_center()
        .gap(10)
        .child(div().text_color(t.muted).child("在 terminal 裡 Cmd-click 一個 .md 路徑，或選一個檔案。"))
        .child(this.button("md-pick", "選檔案…", (cx) => {
          cx.spawn(async (cx) => {
            const files = await pickFiles({ prompt: "選一個 Markdown 檔" });
            const f = files?.[0];
            if (f) this.show(f, cx, false);
          });
        }, true));
    }
    if (this.error) return div().flex_1().p(16).text_color(t.blocked).child(this.error);
    if (this.text == null) return div().flex_1().p(16).text_color(t.dim).child("讀取中…");
    if (this.mode === "source" && this.editor) {
      return div()
        .id("md-src")
        .flex_1()
        .min_h(0)
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .child(Editor.new(this.editor).size_full());
    }
    if (!this.text.trim()) return div().flex_1().p(16).text_color(t.dim).child("（空白檔案）");
    return div()
      .id("md-scroll")
      .flex_1()
      .min_h(0)
      .overflow_y_scrollbar()
      .child(
        v_flex()
          .px(22)
          .py(16)
          .gap(10)
          .text_size(14)
          .text_color(t.foreground)
          .children(this.segments.map((seg, i) => this.segment(seg, i))),
      );
  }

  /** One piece of the document: prose and plain code through TextView, CJK code on the grid. */
  segment(seg, i) {
    const id = `md-${this.path}-${i}`;
    const tv = (text) =>
      TextView.markdown(id, text)
        .selectable(true)
        .raw_html(false) // agent docs write <name>, <host>: show them, don't parse as HTML
        .on_link_click((url, cx) => this.onLink(url, cx));
    if (seg.kind === "md") return seg.text.trim() ? tv(seg.text) : div();
    if (!needsGrid(seg.lines)) return tv(seg.fenced);
    return this.codeGrid(seg, id);
  }

  codeGrid(seg, id) {
    const t = theme();
    const cols = Math.max(1, ...seg.lines.map((l) => cellRuns(l).reduce((n, r) => n + r.cells, 0)));
    const line = (l, j) =>
      h_flex()
        .h(GRID_LINE)
        .flex_none()
        .children(
          cellRuns(l).map((r, k) =>
            div()
              .id(`${id}-${j}-${k}`)
              .flex_none()
              .w(r.cells * CELL) // no clipping: ①, ★ draw wider than their 1 cell and may touch the next
              .whitespace_nowrap()
              .child(r.text),
          ),
        );
    return v_flex()
      .id(`${id}-box`)
      .rounded(6)
      .bg(t.raised)
      .child(
        h_flex()
          .px(10)
          .pt(6)
          .child(div().flex_1())
          .child(this.button(`${id}-copy`, this.copiedBlock === id ? "已複製" : "複製", (cx) => {
            cx.write_to_clipboard(seg.lines.join("\n"));
            this.copiedBlock = id;
            cx.notify();
            cx.timer.after(1500, (cx) => { this.copiedBlock = null; cx.notify(); });
          })),
      )
      .child(
        // No inner scroll container: nested in the page's vertical scroll it culled the top
        // lines once the page was scrolled. The widest diagrams (~100 columns) fit the window.
        div()
          .px(14)
          .pb(12)
          .child(
            v_flex()
              .w(cols * CELL)
              .font_family(GRID_FONT)
              .text_size(GRID_SIZE)
              .line_height(GRID_LINE)
              .text_color(t.foreground)
              .children(seg.lines.map(line)),
          ),
      );
  }

  render(cx) {
    const t = theme();
    return v_flex()
      .id("md-root")
      .size_full()
      .bg(t.background)
      .text_color(t.foreground)
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") {
          cx.stop_propagation();
          this.close();
        }
      })
      .child(this.header())
      .child(this.body());
  }
}
