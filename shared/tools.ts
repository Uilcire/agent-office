// Tools teammates can use while they reply: search the web, read a web page,
// and keep Markdown files in the office's shared workspace. The web server
// and the phone app both run these, each with its own file store.
//
// Nothing here costs money beyond the model's own tokens: searches go to
// Keenable's keyless public tier (rate limited per IP address), and pages are
// fetched directly by whoever runs the tool.

import { checkBoardFile } from "./roles";

export interface FileEntry {
  path: string;
  size: number;
  updatedAt: number;
  /** The teammate who last wrote the file, or null when the user did. */
  updatedBy: string | null;
}

export interface OfficeFile extends FileEntry {
  content: string;
}

export interface FileStore {
  list(): Promise<FileEntry[]>;
  read(path: string): Promise<OfficeFile | null>;
  write(path: string, content: string, authorId: string | null): Promise<void>;
}

type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  url?: string;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

export interface ToolContext {
  files: FileStore;
  /** The teammate using the tool. */
  authorId: string | null;
  fetch: Fetch;
  signal: AbortSignal;
}

export interface ToolSpec {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, { type: string; description: string }>;
    required: string[];
    additionalProperties: false;
  };
}

export const FILE_LIMITS = { path: 120, content: 100_000 };
/** How many times one reply may go back to its tools before it must answer. */
export const MAX_TOOL_ROUNDS = 8;
const PAGE_CHARS = 15_000;
const SEARCH_RESULTS = 6;
const KEENABLE = "https://api.keenable.ai/v1";
const KEENABLE_TITLE = "Agent Office";

export const AGENT_TOOLS: ToolSpec[] = [
  {
    name: "web_search",
    description:
      "Search the web. Returns up to 6 results, each with a title, URL and an extract of the page. Use it for anything current or that you are not sure of, then read_web_page for detail.",
    input_schema: {
      type: "object",
      properties: { query: { type: "string", description: "What to search for, in a few key words." } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "read_web_page",
    description: "Read a web page as plain text (the first 15,000 characters). Give a full http or https URL.",
    input_schema: {
      type: "object",
      properties: { url: { type: "string", description: "The page's full URL." } },
      required: ["url"],
      additionalProperties: false,
    },
  },
  {
    name: "list_files",
    description: "List the Markdown files in the office's shared workspace, with their size and when they last changed.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "read_file",
    description: "Read one Markdown file from the office's shared workspace.",
    input_schema: {
      type: "object",
      properties: { path: { type: "string", description: "The file's path, such as notes/launch-plan.md." } },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "write_file",
    description:
      "Create or replace a Markdown file in the office's shared workspace. The whole file is replaced, so to change a file, read it first and write it back in full. The user and every teammate can see it.",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "The file's path, ending in .md, such as notes/launch-plan.md. Folders are made as needed." },
        content: { type: "string", description: "The file's full Markdown content." },
      },
      required: ["path", "content"],
      additionalProperties: false,
    },
  },
];

/** Added to a teammate's instructions when tools are on. */
export const TOOLS_PROMPT = `You have tools. Use web_search and read_web_page when an answer depends on current or specific facts, and say where a fact came from with its link. The office has a shared workspace of Markdown files: use list_files, read_file and write_file to keep notes, plans and drafts there when the user asks for a document or when work should outlast the chat. When you mention a workspace file, link it like [plan.md](file:notes/plan.md) so the user can tap it to open the file; don't write a bare path. Keep using a tool only as long as it helps; then answer.`;

/**
 * Added to every teammate's instructions, on the web and the phone: how to
 * write so replies and files read easily (answer first, short chunks, narrow
 * tables). See the readability research in the project's docs.
 */
export const WRITING_PROMPT = `How to write:
- Open with the answer, decision or ask in the first sentence. Reasons and details come after. No preamble and no closing recap.
- Keep a chat reply to about one phone screen (roughly 150 words, or 150 Chinese characters). If there is more, and you can write workspace files, put the full version in a file and reply with the conclusion and a link to it.
- One idea per paragraph, two to four sentences. Keep sentences under about 25 words (about 40 Chinese characters).
- Headings state the point ("Migration slips to Friday"), not the topic ("Status"). Someone reading only the headings and first sentences should get the whole story.
- Put the key word first in each sentence and bullet. Use numbers, dates and names rather than vague adjectives.
- Lists have at most seven items; group longer ones under subheadings.
- Use a table only to compare items on the same attributes, with at most three short columns and no sentences in cells. With more attributes, write a short block per item instead: a bold item name, then one bullet per attribute.
- Format with Markdown so a reply scans at a glance: **bold** the key fact or decision, bullets for three or more parallel items, numbered steps for a sequence, and a short ## heading per part when a reply has two or more parts. Leave a one- or two-sentence reply unformatted.
- In a file or report, start with a three to five line summary (the conclusion, why, and what the user needs to do), then sections in order of importance.`;

/** Added to a teammate's instructions when the user reads on a phone. */
export const PHONE_PROMPT = `The user is reading this on a phone. Keep the layout narrow: no tables with more than two columns (use a short block per item instead), short paragraphs, and short lines in code blocks.`;

/** Thrown for unusable tool input; its message goes back to the model. */
export class ToolInputError extends Error {}

/**
 * The canonical form of a workspace path: relative, forward slashes, ending
 * in .md, made of letters, digits, spaces, dots, dashes and underscores.
 */
export function normalizeFilePath(raw: unknown): string {
  if (typeof raw !== "string") throw new ToolInputError("The path must be text, such as notes/plan.md.");
  let path = raw.trim().replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/{2,}/g, "/");
  if (path === "") throw new ToolInputError("The path is empty. Give one such as notes/plan.md.");
  if (!/\.md$/i.test(path)) path += ".md";
  if (path.length > FILE_LIMITS.path) throw new ToolInputError(`The path is longer than ${FILE_LIMITS.path} characters.`);
  if (!/^[\p{L}\p{N} ._\-/]+$/u.test(path)) {
    throw new ToolInputError("The path may use only letters, digits, spaces, dots, dashes, underscores and slashes.");
  }
  if (path.split("/").some((part) => part.trim() === "" || part === "." || part === "..")) {
    throw new ToolInputError("Each folder in the path needs a name, and . or .. are not allowed.");
  }
  return path;
}

/**
 * What a teammate is doing while a tool runs, as a phrase that follows
 * "Rex is …", such as "researching “Q3 pricing”" or "drafting notes/plan.md".
 */
export function toolActivity(name: string, input: unknown): string {
  const args = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const path = typeof args.path === "string" ? ` ${clip(args.path, 60)}` : "";
  switch (name) {
    case "web_search":
      return typeof args.query === "string" ? `researching “${clip(args.query, 60)}”` : "researching";
    case "read_web_page": {
      let host = "";
      try {
        host = typeof args.url === "string" ? new URL(args.url).host.replace(/^www\./, "") : "";
      } catch {
        // Not a URL; the tool will say so.
      }
      return `reading ${host || "a web page"}`;
    }
    case "list_files":
      return "looking through the files";
    case "read_file":
      return `reading${path || " a file"}`;
    case "write_file":
      return `drafting${path || " a doc"}`;
    default:
      return "working";
  }
}

/** One word for a status pill: "Researching…", "Drafting…", or "Working…" when no tool is running. */
export function activityWord(activity: string | undefined): string {
  const word = (activity ?? "").split(" ")[0] || "working";
  return `${word[0].toUpperCase()}${word.slice(1)}…`;
}

export interface ToolOutcome {
  content: string;
  isError: boolean;
}

/** Run one tool call. Never throws: failures come back as an error result the model can read. */
export async function runTool(name: string, input: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  const args = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  try {
    switch (name) {
      case "web_search":
        return { content: await webSearch(requireText(args.query, "query"), ctx), isError: false };
      case "read_web_page":
        return { content: await readWebPage(requireText(args.url, "url"), ctx), isError: false };
      case "list_files": {
        const files = await ctx.files.list();
        if (files.length === 0) return { content: "The workspace has no files yet.", isError: false };
        const lines = files.map((f) => `- ${f.path} (${f.size} characters, changed ${new Date(f.updatedAt).toISOString()})`);
        return { content: lines.join("\n"), isError: false };
      }
      case "read_file": {
        const path = normalizeFilePath(args.path);
        const file = await ctx.files.read(path);
        if (!file) return { content: `There is no file at ${path}. Use list_files to see what exists.`, isError: true };
        return { content: file.content || "(The file is empty.)", isError: false };
      }
      case "write_file": {
        const path = normalizeFilePath(args.path);
        if (typeof args.content !== "string") throw new ToolInputError("content must be the file's full text.");
        if (args.content.length > FILE_LIMITS.content) {
          throw new ToolInputError(`The file is longer than ${FILE_LIMITS.content} characters. Split it into several files.`);
        }
        if (path.startsWith("boards/")) checkBoardFile(args.content);
        const existed = (await ctx.files.read(path)) !== null;
        await ctx.files.write(path, args.content, ctx.authorId);
        return { content: `${existed ? "Updated" : "Created"} ${path} (${args.content.length} characters).`, isError: false };
      }
      default:
        return { content: `There is no tool called ${name}.`, isError: true };
    }
  } catch (err) {
    if (ctx.signal.aborted) throw err;
    const message = err instanceof Error ? err.message : String(err);
    return { content: message || "The tool failed.", isError: true };
  }
}

function requireText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new ToolInputError(`${field} must be non-empty text.`);
  return value.trim();
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

async function keenable(path: string, body: unknown, ctx: ToolContext): Promise<unknown> {
  let response: Awaited<ReturnType<Fetch>>;
  try {
    response = await ctx.fetch(`${KEENABLE}/${path}/public`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-Keenable-Title": KEENABLE_TITLE },
      body: JSON.stringify(body),
      signal: ctx.signal,
    });
  } catch (err) {
    if (ctx.signal.aborted) throw err;
    throw new Error("The web search service could not be reached. Try again later, or answer without it.");
  }
  if (response.status === 429) throw new Error("Web search is busy right now (the free tier's hourly limit). Try again later.");
  if (!response.ok) throw new Error(`Web search failed (status ${response.status}).`);
  return JSON.parse(await response.text());
}

async function webSearch(query: string, ctx: ToolContext): Promise<string> {
  const body = (await keenable("search", { query: clip(query, 400) }, ctx)) as { results?: unknown };
  const results = (Array.isArray(body.results) ? body.results : [])
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .slice(0, SEARCH_RESULTS);
  if (results.length === 0) return `No results for "${query}".`;
  return results
    .map((r, i) => {
      const title = typeof r.title === "string" && r.title ? r.title : "(untitled)";
      const url = typeof r.url === "string" ? r.url : "";
      const snippet = typeof r.snippet === "string" ? clip(r.snippet.replace(/\s+/g, " ").trim(), 700) : "";
      const date = typeof r.published_at === "string" ? ` (${r.published_at.slice(0, 10)})` : "";
      return `${i + 1}. ${title}${date}\n${url}\n${snippet}`;
    })
    .join("\n\n");
}

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[.*\])$/i;

async function readWebPage(raw: string, ctx: ToolContext): Promise<string> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ToolInputError("That is not a full URL. Give one starting with https://.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new ToolInputError("Only http and https pages can be read.");
  if (PRIVATE_HOST.test(url.hostname)) throw new ToolInputError("Pages on private or local addresses cannot be read.");

  let direct = "";
  let problem = "";
  try {
    const response = await ctx.fetch(url.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; AgentOffice/1.0; +https://github.com)",
        Accept: "text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.5",
      },
      signal: ctx.signal,
    });
    const type = response.headers.get("content-type") ?? "";
    const size = Number(response.headers.get("content-length") ?? "0");
    if (!response.ok) problem = `The page answered with status ${response.status}.`;
    else if (size > 5_000_000) problem = "The page is too large to read.";
    else if (type && !/text|html|json|xml/i.test(type)) problem = `The page is not text (${type.split(";")[0]}).`;
    else {
      const body = await response.text();
      const page = /html|xml/i.test(type) || /^\s*</.test(body) ? htmlToText(body) : { title: "", text: body };
      direct = (page.title ? `# ${page.title}\n\n` : "") + page.text;
    }
  } catch (err) {
    if (ctx.signal.aborted) throw err;
    problem = "The page could not be reached.";
  }

  // Pages that block plain requests, or build their text with scripts, often
  // read fine through Keenable's free reader. Try it before giving up.
  if (direct.trim().length < 200) {
    try {
      const body = (await keenable("fetch", { urls: [url.toString()], max_chars: PAGE_CHARS }, ctx)) as { results?: unknown };
      const page = Array.isArray(body.results) ? (body.results[0] as Record<string, unknown> | undefined) : undefined;
      if (page && typeof page.content === "string" && page.content.trim() && !page.error) {
        const title = typeof page.title === "string" && page.title ? `# ${page.title}\n\n` : "";
        return finishPage(url.toString(), title + page.content);
      }
    } catch (err) {
      if (ctx.signal.aborted) throw err;
    }
  }
  if (direct.trim() === "") throw new Error(problem || "The page has no readable text.");
  return finishPage(url.toString(), direct);
}

function finishPage(url: string, text: string): string {
  const cut = text.length > PAGE_CHARS;
  return `Source: ${url}\n\n${cut ? text.slice(0, PAGE_CHARS) : text}${cut ? "\n\n[The page goes on; only the start is shown.]" : ""}`;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** A web page's title and readable text, with headings, list items and links kept in a Markdown-like form. */
export function htmlToText(html: string): { title: string; text: string } {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim());
  let body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  const main = body.match(/<(main|article)[^>]*>([\s\S]*)<\/\1>/i)?.[2];
  if (main && main.length > 500) body = main;
  const text = body
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|form)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([1-6])[^>]*>/gi, (_m, level: string) => `\n\n${"#".repeat(Number(level))} `)
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, inner: string) => {
      const label = inner.replace(/<[^>]+>/g, "").trim();
      return label ? `[${label}](${href})` : "";
    })
    .replace(/<(br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|tr|table|ul|ol|blockquote|pre|header)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ");
  const cleaned = decodeEntities(text)
    .split("\n")
    .map((line) => line.replace(/[ \t\f\v\u00a0]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title, text: cleaned };
}

/** Text from separate rounds of one reply, joined by a blank line. */
export function textJoiner(onText: (delta: string) => void) {
  let text = "";
  let roundStarted = false;
  return {
    get text() {
      return text;
    },
    newRound() {
      roundStarted = false;
    },
    push(delta: string) {
      if (!roundStarted && text !== "") {
        const gap = text.endsWith("\n\n") ? "" : text.endsWith("\n") ? "\n" : "\n\n";
        if (gap) {
          text += gap;
          onText(gap);
        }
      }
      roundStarted = true;
      text += delta;
      onText(delta);
    },
  };
}

// ---------- files in chat messages ----------

/** The workspace path a link points at, for links written like [plan.md](file:notes/plan.md); null for other links. */
export function fileLinkTarget(href: string | undefined): string | null {
  if (!href || !href.startsWith("file:")) return null;
  let path = href.slice(5).replace(/^\/+/, "");
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep it as written.
  }
  try {
    return normalizeFilePath(path);
  } catch {
    return null;
  }
}

/** Workspace files a message refers to, by a file: link or by naming an existing file's path, in order of first mention. */
export function filesMentioned(text: string, known: readonly string[]): string[] {
  const found = new Map<string, number>();
  for (const match of text.matchAll(/\]\((file:[^)]+)\)/g)) {
    const path = fileLinkTarget(match[1]);
    if (path && !found.has(path)) found.set(path, match.index ?? 0);
  }
  for (const path of known) {
    const at = text.indexOf(path);
    if (at !== -1 && !found.has(path)) found.set(path, at);
  }
  return [...found.entries()].sort((a, b) => a[1] - b[1]).map(([path]) => path);
}

/** How messages the user sent mid-task are put in front of the model at its next step. */
export function steerNote(messages: string[]): string {
  return `The user sent ${messages.length === 1 ? "this message" : "these messages"} while you were working. Take ${messages.length === 1 ? "it" : "them"} into account from here on, and adjust what you are doing if needed:\n\n${messages.join("\n\n")}`;
}

// ---------- OpenAI-style tool calls ----------

/** The tools in the shape OpenAI-style chat APIs take. */
export function openAiTools(): unknown[] {
  return AGENT_TOOLS.map((tool) => ({
    type: "function",
    function: { name: tool.name, description: tool.description, parameters: tool.input_schema },
  }));
}

export interface OpenAiToolCall {
  id: string;
  name: string;
  arguments: string;
}

/** Collects tool calls that arrive in pieces across a streamed OpenAI-style reply. */
export class OpenAiToolCalls {
  private calls: OpenAiToolCall[] = [];

  add(deltas: unknown): void {
    if (!Array.isArray(deltas)) return;
    for (const raw of deltas) {
      const d = raw as { index?: number; id?: string; function?: { name?: string; arguments?: string } };
      const index = typeof d.index === "number" ? d.index : this.calls.length;
      const call = (this.calls[index] ??= { id: "", name: "", arguments: "" });
      if (d.id) call.id = d.id;
      if (d.function?.name) call.name += d.function.name;
      if (d.function?.arguments) call.arguments += d.function.arguments;
    }
  }

  get list(): OpenAiToolCall[] {
    return this.calls.filter(Boolean).map((c, i) => ({ ...c, id: c.id || `call_${i}` }));
  }
}

/** Parse a tool call's JSON arguments. Unusable input becomes an object the tool will reject. */
export function parseToolInput(json: string): unknown {
  if (json.trim() === "") return {};
  try {
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object" && !Array.isArray(value) ? value : { invalid: json };
  } catch {
    return { invalid: json };
  }
}
