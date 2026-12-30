# Markdown preview

Cmd-click a `.md` path in any terminal and the file opens, rendered, in a large dialog
centered over the terminals. Plans and notes that agents write become readable without
leaving Herdr. ASCII diagrams that mix Chinese, Japanese or Korean text with box-drawing
lines stay aligned, the way they look in a terminal. A click outside the dialog or Esc closes it.

![Markdown preview](preview.png)

## What you see

- A dialog, 1400 px wide and 86% of the window tall, centered over a dimmed window.
  1400 px is about 160 terminal columns, the width at which `glow -w 160` reads well. It
  was tuned on a 1512 px wide window; on narrower windows, check that it fits.
- **Header**, 44 px tall, with a 1 px `border` line under it, 12 px side padding:
  - left: the file name (13 px, semibold, `foreground`) over its folder (11 px, `dim`),
    with the home folder shortened to `~`. When you have followed a link to another file,
    a `←` button comes first.
  - right: text buttons, each 24 px tall, 12 px text, rounded 6 px. The selected button
    uses `raised`/`foreground`; the others use `background`/`muted`, and hovered ones
    `hover`:
    `預覽` (preview), `原始碼` (source), `複製路徑` (copy path; reads `已複製` for 1.5 s),
    `用預設 App 開` (open in the default app), `×`.
- **Body**, scrolling vertically with a scrollbar: the document at 14 px with 22 px side
  padding and 16 px at the top and bottom. Headings, lists, tables, quotes, links and code
  come from Herdr's Markdown view.
  - Code blocks that are pure ASCII look like normal Markdown code, with syntax colors.
  - Code blocks with any non-ASCII character are drawn on a character grid:
    - background `raised`, rounded 6 px, and a `複製` (copy) button at the top right;
    - Menlo at 13.29 px (so one character is exactly 8 px), 20 px line height;
    - every character gets a fixed width: 1 cell of 8 px, or 2 cells for East Asian wide
      and fullwidth characters.
- `原始碼` switches the body to a read-only Markdown editor: Herdr's terminal font,
  12.5 px, soft wrap, Markdown syntax colors from the theme's ANSI colors.
- Messages in the body: `讀取中…` (loading), `找不到這個檔案…` (file not found, in
  `blocked` red), `（空白檔案）` (empty file).
- Opened from the command palette with no file: `在 terminal 裡 Cmd-click 一個 .md
  路徑，或選一個檔案。` ("Cmd-click a .md path in a terminal, or pick a file.") and a
  `選檔案…` (pick a file) button.

## How it behaves

- **Opening.** Cmd-click (Ctrl-click off macOS) a terminal path ending in `.md`,
  `.markdown` or `.mdx`, case-insensitive. Herdr finds the path the same way it does for
  its own link clicks; this mod only answers clicks that match. If Herdr can't resolve
  the path to a local file (remote terminal, missing file, `link.path` null), the mod
  passes and Herdr opens it the usual way.
- **Also from the palette:** "Markdown preview" (search words include markdown, md,
  preview, readme, 預覽, 文件), then `選檔案…`.
- **Closing:** a click outside the dialog, Esc, or `×`. The dialog takes the keyboard
  when it opens, so Esc works right away.
- **Live reload.** While the app window is active, the mod re-reads the file every 2 s
  and redraws only when the text changed. A file an agent is still writing stays current.
- **Links inside the document:**
  - another Markdown file (relative, `~/`, absolute or `file://`; `#anchor`, `?query` and a
    trailing `:line[:col]` are dropped) opens in the same dialog, and `←` goes back;
  - `#heading` on its own does nothing;
  - `http`, `https` and `mailto:` links open with the system opener (`open`);
  - any other local file is revealed in Finder (`open -R`), never opened, and other
    schemes (`vscode://`, `javascript:`, `smb://`…) do nothing. A link in a document can't
    launch an app or a script.
- **Text selection.** Prose can be selected and copied. Grid code blocks can't be
  selected, so use their `複製` button.
- It doesn't care about agent status: it only reads files.

## Built from

- `mods/md-preview/mod.json`:
  - `"place": "none"`, `"focusable": true`;
  - overlay `{ "kind": "dialog", "width": 1400, "height": 0.86 }`;
  - `link_handlers: [{ "kind": "file", "pattern": "(?i)\\.(md|markdown|mdx)$" }]`;
  - one palette entry running `mod.open {name: "md-preview"}`.
  - The first time Herdr sees the link rules, it adds `"md-preview"` to the layout's
    root `link_handlers`.
- `link.js` exports `handleLink({link})`. It returns `"pass"` when `link.path` is null.
  Otherwise it calls `openOverlay({ mod: "md-preview", kind: "dialog", width: 1400,
  height: 0.86, props: { path } })` and returns `"handled"`.
- `main.js`, one `View`:
  - herdr functions: `readTextFile`, `exec("open", …)`, `home`, `theme`, `settings`,
    `props`, `closeOverlay`, `pickFiles`, `window` (pause polling while inactive),
    `checking`;
  - gpui-base: `TextView.markdown(...)` with `.selectable(true)`, `.raw_html(false)` and
    `.on_link_click(...)`; `EditorState` with `Editor` for the source view.
- `lib.js`, pure functions with no herdr imports, tested with `node --test`:
  - `resolveLink(fromFile, url, home)` → `md | file | url | anchor`;
  - `splitMarkdown(text)` → prose and fenced code segments (``` or ~~~, up to 3 spaces of
    indent; an unclosed fence runs to the end);
  - `needsGrid(lines)`: any non-ASCII character;
  - `isWide(codePoint)`: East Asian Wide/Fullwidth ranges;
  - `cellRuns(line)`: boxes of `{text, cells}`. Runs of spaces become empty boxes, each
    wide character gets its own 2-cell box, other characters are grouped, and tabs move
    to the next stop of 4.
- How the document is drawn: split it with `splitMarkdown`. Prose and ASCII code blocks
  go to `TextView.markdown`, each piece its own TextView. Grid blocks become a column of
  rows; each row is an `h_flex` of fixed-width `div`s, `w(cells × CELL)` and
  `whitespace_nowrap()`.
- Programs it runs: `open`, the macOS opener, for web/mail links (checked by
  `isSafeUrl`) and `用預設 App 開`, and `open -R` to reveal other linked files in Finder. It
  reads only the file you clicked and files you follow links to. It never writes and
  never uses the network.

## Watch out

- **CJK in code blocks drifts in TextView.** It draws code in a monospace font, but CJK,
  `①`, `★` and `→` come from fallback fonts whose widths aren't exactly 1 or 2 columns, so
  the right edges of diagrams wander. The grid fixes this. Give each box an exact width,
  and don't clip it: `①` and `★` count as 1 cell, as in terminals, but are drawn wider,
  and `overflow_hidden()` cuts them in half. Keep the cell a whole number of pixels: with
  7.83 px cells every box snapped to pixels on its own, and rows made of more boxes drifted
  a few px to the right.
- **Don't nest a horizontal scroll container in the vertical one.** An
  `overflow_x_scroll()` inside the page's `overflow_y_scrollbar()` culled the top lines of
  a code block once the page was scrolled. Code blocks have no scroll of their own, so one
  wider than the dialog (more than about 175 columns) runs past its box.
- **`raw_html(false)` is needed.** Agent docs write placeholders like `<name>` and
  `<host>` outside code. With HTML on, they vanish as unknown tags.
- **Make state in handlers, never in `render`.** Create `EditorState` (and any
  `InputState`) in `init`, an event handler or a task. In `render` it throws "cannot run
  during render".
- **Don't pass document links straight to `open`.** A link to `./x.command` or an `.app`
  would run it on click. Only `http(s)`/`mailto` go to `open`; other files are revealed.
- **It assumes macOS:** `open`, Menlo's 0.602 em advance, and the Cmd-click wording. On
  Linux, use `xdg-open` and a monospace font with a known advance, and set `CELL` to match.
- **A dialog dims the window and blocks the terminals while open.** That's the price of
  closing on an outside click. A `"window"` overlay keeps the terminals usable and can be
  dragged, but only `×` or Esc closes it.
- Images with relative paths in the Markdown aren't resolved against the file's folder.
- A `:line` in the clicked path doesn't scroll to that line; the document opens at the top.
- `herdr-app check` renders only the empty state (no props, and nothing loads during a
  check). Try a real click on a file with a CJK diagram before calling it done.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/md-preview` passes, and the layout's root
  `link_handlers` lists `md-preview`.
- Cmd-clicking `README.md` in a terminal opens the dialog with the rendered file. A click
  outside it closes it, and so does Esc.
- Cmd-clicking a `.go` path still opens it the usual way, not in the dialog.
- In a fenced block with Chinese text and `│` borders, the right borders line up (each
  CJK character takes exactly two Latin cells), and `①` isn't cut off. Scroll so the
  block's top is half off screen: its first lines are still drawn.
- `<name>` written in prose shows as text.
- A link to `./run.command` reveals the file in Finder and doesn't run it.
- A relative link to another `.md` opens it in place, and `←` returns.
- Edit the open file from a terminal: the dialog shows the change within about 2 s.
- `原始碼` shows the raw Markdown, and `預覽` returns to the rendered view.
- `node --test tests/*.test.mjs` passes.
