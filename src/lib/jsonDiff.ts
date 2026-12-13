import { prettyJson } from "./canonical";

export type DiffKind = "same" | "add" | "remove";

export interface DiffLine {
  kind: DiffKind;
  text: string;
  oldNo: number | null;
  newNo: number | null;
  /** True when this line touches a path the diagnosis flagged as drifting. */
  drift: boolean;
}

export interface DiffResult {
  lines: DiffLine[];
  added: number;
  removed: number;
}

/** Last key segment of a dotted path — "data.object.amount" -> "amount". */
function keyOf(path: string): string {
  const parts = path.split(".").filter((p) => p.length > 0);
  return parts.length > 0 ? parts[parts.length - 1] : path;
}

/**
 * Line diff over two pretty-printed JSON documents, via LCS.
 * Payloads here are small (tens of lines) so the O(n·m) table is fine; a
 * larger document falls back to a coarse block diff instead of hanging.
 */
export function diffJson(
  before: unknown,
  after: unknown,
  driftPaths: string[] = [],
): DiffResult {
  const a = prettyJson(before).split("\n");
  const b = prettyJson(after).split("\n");
  const driftKeys = Array.from(new Set(driftPaths.map(keyOf)));

  const markDrift = (text: string): boolean =>
    driftKeys.some((key) => text.includes(`"${key}"`));

  if (a.length * b.length > 250_000) {
    const lines: DiffLine[] = [
      ...a.map((text, i) => ({
        kind: "remove" as DiffKind,
        text,
        oldNo: i + 1,
        newNo: null,
        drift: markDrift(text),
      })),
      ...b.map((text, i) => ({
        kind: "add" as DiffKind,
        text,
        oldNo: null,
        newNo: i + 1,
        drift: markDrift(text),
      })),
    ];
    return { lines, added: b.length, removed: a.length };
  }

  // LCS length table.
  const table: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] =
        a[i] === b[j]
          ? table[i + 1][j + 1] + 1
          : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }

  const lines: DiffLine[] = [];
  let added = 0;
  let removed = 0;
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({
        kind: "same",
        text: a[i],
        oldNo: i + 1,
        newNo: j + 1,
        drift: false,
      });
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      lines.push({
        kind: "remove",
        text: a[i],
        oldNo: i + 1,
        newNo: null,
        drift: markDrift(a[i]),
      });
      removed += 1;
      i += 1;
    } else {
      lines.push({
        kind: "add",
        text: b[j],
        oldNo: null,
        newNo: j + 1,
        drift: markDrift(b[j]),
      });
      added += 1;
      j += 1;
    }
  }
  while (i < a.length) {
    lines.push({
      kind: "remove",
      text: a[i],
      oldNo: i + 1,
      newNo: null,
      drift: markDrift(a[i]),
    });
    removed += 1;
    i += 1;
  }
  while (j < b.length) {
    lines.push({
      kind: "add",
      text: b[j],
      oldNo: null,
      newNo: j + 1,
      drift: markDrift(b[j]),
    });
    added += 1;
    j += 1;
  }

  return { lines, added, removed };
}
