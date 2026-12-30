// Cmd-click (Ctrl-click) on a .md path in a terminal opens it in the md-preview window.
// Remote or unresolved paths (link.path null) pass, so Herdr's usual opener handles them.
import { openOverlay } from "herdr";

export async function handleLink({ link }) {
  if (!link?.path) return "pass";
  openOverlay({
    mod: "md-preview",
    kind: "dialog", // centered; a click outside it or Esc closes it
    width: 1400, // px: the terminal area with the sidebar folded on a 14" MacBook, about 160 columns (glow -w 160)
    height: 0.86,
    props: { path: link.path },
  });
  return "handled";
}
