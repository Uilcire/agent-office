// A rehype step for Markdown tables. It labels each body cell with its
// column's heading (data-label), so CSS can show a narrow table as one card
// per row ("heading: value"), and it marks the tables that read better as
// cards (three or more columns, or long cells; see shared/doc.ts).
import { tableWantsCards } from "../shared/doc";

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function textOf(node: HastNode): string {
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

function elements(node: HastNode, tag: string, into: HastNode[] = []): HastNode[] {
  for (const child of node.children ?? []) {
    if (child.type !== "element") continue;
    if (child.tagName === tag) into.push(child);
    else if (child.tagName !== "table") elements(child, tag, into);
  }
  return into;
}

function labelTable(table: HastNode) {
  const rows = elements(table, "tr");
  const cells = (row: HastNode) => (row.children ?? []).filter((c) => c.type === "element" && (c.tagName === "td" || c.tagName === "th"));
  const head = rows[0] ? cells(rows[0]).map((c) => textOf(c).trim()) : [];
  for (const row of rows.slice(1)) {
    cells(row).forEach((cell, i) => {
      cell.properties = { ...cell.properties, dataLabel: head[i] ?? "" };
    });
  }
  if (tableWantsCards(rows.map((row) => cells(row).map((c) => textOf(c).trim())))) {
    table.properties = { ...table.properties, dataCards: "true" };
  }
}

function walk(node: HastNode) {
  for (const child of node.children ?? []) {
    if (child.type === "element" && child.tagName === "table") labelTable(child);
    else walk(child);
  }
}

export function rehypeTableLabels() {
  return (tree: HastNode) => walk(tree);
}
