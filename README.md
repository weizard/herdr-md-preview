# Markdown preview for Herdr

Cmd-click a `.md` path in any [Herdr](https://herdr.dev) terminal to read the file rendered,
in a large dialog over your terminals. It's useful for the plans and notes your agents write.

![Markdown preview: a plan with a Chinese/English diagram, a table and Go code](preview.png)

## What you can do

- **Open from a terminal.** Cmd-click a path ending in `.md`, `.markdown` or `.mdx`. The
  file opens rendered, with headings, lists, tables, quotes and code. Other paths open the
  way they always did.
- **Read diagrams that mix CJK and box lines.** Code blocks with Chinese, Japanese or
  Korean text are drawn on a character grid, the way a terminal draws them. Each wide
  character takes exactly two cells, so ASCII diagrams stay aligned.
- **Watch a file being written.** The open file is re-read every 2 seconds, so a doc an
  agent is still writing stays current.
- **Follow links.** A link to another Markdown file opens it in the same dialog, and `←`
  goes back. `http`, `https` and `mailto` links open in your browser or mail app.
- **Switch to the source.** `原始碼` shows the raw Markdown; `預覽` goes back.
- **Copy.** Copy the file's path, or a whole diagram with its `複製` button.
- **Close.** Click outside the dialog, press Esc, or click `×`.

The interface labels are in Traditional Chinese: 預覽 (preview), 原始碼 (source),
複製路徑 (copy path), 用預設 App 開 (open in default app).

## Install

Ask your Herdr agent to "add the mod at github.com/weizard/herdr-md-preview".

Or by hand:

```sh
git clone https://github.com/weizard/herdr-md-preview
cp -R herdr-md-preview/mods/md-preview ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/md-preview
```

The first time Herdr loads the mod, it adds `"md-preview"` to your layout's
`link_handlers`. From then on, Cmd-clicks on Markdown paths come to this mod.

You can also open it from the command palette: search "Markdown preview" and pick a file.

Requires macOS. It uses `open` and the Menlo font.

## What it touches

- **Reads** only the file you clicked and Markdown files you follow links to.
- **Writes** nothing, and **doesn't use the network**.
- **Runs** only macOS `open`:
  - for `http(s)`/`mailto` links;
  - for the `用預設 App 開` button;
  - with `open -R` to show other linked files in Finder.
- A link in a document can't launch an app or a script. Local files that aren't Markdown
  are only revealed in Finder, never opened, and other URL schemes do nothing.

## Uninstall

Delete `~/.config/herdr-app/mods/md-preview`, then remove `"md-preview"` from
`link_handlers` in your layout file (in `~/.config/herdr-app/layouts/`).

## Limits

- A `:line` suffix on the clicked path doesn't scroll to that line.
- Images with relative paths inside the Markdown aren't shown.
- The dialog is 1400 px wide, about 160 terminal columns. A diagram wider than that runs
  past its box.

## Develop

```sh
npm test       # node --test on the pure helpers in lib.js
./install.sh   # test, copy into ~/.config/herdr-app/mods, herdr-app check
```

[RECIPE.md](RECIPE.md) is the brief for building this mod from scratch.

## License

[MIT](LICENSE)
