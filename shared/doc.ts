// Splitting a Markdown doc for reading: the part before the first "## "
// heading is the summary, and each "## " heading starts a section. Viewers
// show the summary open and the sections as collapsible parts, so a long
// file reads as conclusion first, details on demand.

export interface DocSection {
  title: string;
  body: string;
}

export interface DocParts {
  /** Everything before the first "## " heading, the "# " title included. */
  intro: string;
  sections: DocSection[];
}

export function splitDoc(markdown: string): DocParts {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const sections: DocSection[] = [];
  const intro: string[] = [];
  let current: { title: string; body: string[] } | null = null;
  let fenced = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const heading = !fenced ? /^##\s+(.+?)\s*#*\s*$/.exec(line) : null;
    if (heading) {
      if (current) sections.push({ title: current.title, body: current.body.join("\n").trim() });
      current = { title: heading[1], body: [] };
    } else if (current) {
      current.body.push(line);
    } else {
      intro.push(line);
    }
  }
  if (current) sections.push({ title: current.title, body: current.body.join("\n").trim() });
  return { intro: intro.join("\n").trim(), sections };
}

/**
 * Whether a doc is long enough to fold its sections: about two phone screens
 * (roughly 500 Chinese or 1,000 Latin characters), with at least two sections.
 */
export function shouldFold(markdown: string, parts: DocParts): boolean {
  return parts.sections.length >= 2 && textWidth(markdown) > 1000;
}

/**
 * Whether a table reads better as one card per row on a narrow screen:
 * three or more columns, or any cell longer than a short phrase.
 */
export function tableWantsCards(rows: string[][]): boolean {
  const columns = Math.max(0, ...rows.map((row) => row.length));
  if (columns >= 3) return true;
  return rows.slice(1).some((row) => row.some((cell) => textWidth(cell) > 24));
}

/** Rough display width: a Chinese, Japanese or Korean character counts as two Latin ones. */
function textWidth(text: string): number {
  let width = 0;
  for (const ch of text) width += /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 2 : 1;
  return width;
}
