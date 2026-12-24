import type { OcrWord } from "./receipt-types";

const LOOKALIKES: Record<string, string> = {
  Α: "A",
  Β: "B",
  Ε: "E",
  Ζ: "Z",
  Η: "H",
  Ι: "I",
  Κ: "K",
  Μ: "M",
  Ν: "N",
  Ο: "O",
  Ρ: "P",
  Τ: "T",
  Υ: "Y",
  Χ: "X",
  Ϲ: "C",
  Ϳ: "J",
  Ѕ: "S",
  α: "a",
  β: "b",
  ε: "e",
  ι: "i",
  κ: "k",
  ν: "v",
  ο: "o",
  ρ: "p",
  τ: "t",
  υ: "u",
  χ: "x",
  γ: "y",
  η: "n",
  ω: "w",
  ϲ: "c",
  ς: "s",
  А: "A",
  В: "B",
  Е: "E",
  К: "K",
  М: "M",
  Н: "H",
  О: "O",
  Р: "P",
  С: "C",
  Т: "T",
  Х: "X",
  У: "Y",
  І: "I",
  Ј: "J",
  Ү: "Y",
  Ԛ: "Q",
  Ԝ: "W",
  а: "a",
  в: "b",
  е: "e",
  к: "k",
  м: "m",
  н: "h",
  о: "o",
  р: "p",
  с: "c",
  т: "t",
  х: "x",
  у: "y",
  і: "i",
  ј: "j",
  ѕ: "s",
  ԛ: "q",
  ԝ: "w",
  ү: "y",
};

const LOOKALIKE_RE = new RegExp(`[${Object.keys(LOOKALIKES).join("")}]`, "g");

export function normalizeWord(raw: string) {
  let s = raw
    .normalize("NFKC")
    .replace(/[​-‏⁠﻿]/g, "")
    .replace(LOOKALIKE_RE, (c) => LOOKALIKES[c] ?? c)
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-");
  s = s.replace(/^R\$(?=\.?$|\.?\d)/, "Rs");
  if (/\d/.test(s) && /^[₹$]?[\dOoIl.,]+$/.test(s) && /\d.*\d/.test(s))
    s = s.replace(/[Oo]/g, "0").replace(/[Il]/g, "1");
  return s;
}

export function tidyCase(s: string) {
  const letters = s.replace(/[^A-Za-z]/g, "");
  if (letters.length < 4 || letters !== letters.toUpperCase()) return s;
  return s
    .toLowerCase()
    .replace(/(^|[\s(/&-])([a-z])/g, (_, p, c) => p + c.toUpperCase());
}

export type Row = {
  words: number[];
  text: string;
  starts: number[];
  top: number;
  bottom: number;
  height: number;
};

export function deskew(words: OcrWord[], aspect = 1): OcrWord[] {
  const byLine = new Map<number, OcrWord[]>();
  for (const w of words) byLine.set(w.line, [...(byLine.get(w.line) ?? []), w]);
  const slopes: number[] = [];
  for (const ws of byLine.values()) {
    if (ws.length < 2) continue;
    const pts = ws.map(
      (w) => [(w.box[0] + w.box[2]) / 2, (w.box[1] + w.box[3]) / 2] as const,
    );
    const xs = pts.map((p) => p[0]);
    if (Math.max(...xs) - Math.min(...xs) < 0.06) continue;
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    let num = 0;
    let den = 0;
    for (const [x, y] of pts) {
      num += (x - mx) * (y - my);
      den += (x - mx) ** 2;
    }
    if (den > 0) slopes.push(num / den);
  }
  if (slopes.length < 2) return words;
  slopes.sort((a, b) => a - b);
  const slope = slopes[Math.floor(slopes.length / 2)]!;
  if (Math.abs(slope * aspect) < 0.005 || Math.abs(slope * aspect) > 0.35)
    return words;
  return words.map((w) => {
    const dy = -slope * ((w.box[0] + w.box[2]) / 2 - 0.5);
    return { ...w, box: [w.box[0], w.box[1] + dy, w.box[2], w.box[3] + dy] };
  });
}

export function buildRows(words: OcrWord[]): Row[] {
  const lines = new Map<number, number[]>();
  words.forEach((w, i) => {
    const l = lines.get(w.line) ?? [];
    l.push(i);
    lines.set(w.line, l);
  });
  type Band = { idx: number[]; top: number; bottom: number };
  const bands: Band[] = [...lines.values()].map((idx) => ({
    idx,
    top: Math.min(...idx.map((i) => words[i]!.box[1])),
    bottom: Math.max(...idx.map((i) => words[i]!.box[3])),
  }));
  bands.sort((a, b) => a.top + a.bottom - (b.top + b.bottom));

  const rows: Band[] = [];
  for (const b of bands) {
    const c = (b.top + b.bottom) / 2;
    const h = b.bottom - b.top;
    const row = rows.find((r) => {
      const rc = (r.top + r.bottom) / 2;
      const rh = r.bottom - r.top;
      return Math.abs(rc - c) < Math.min(h, rh) * 0.5;
    });
    if (row) {
      row.idx.push(...b.idx);
      row.top = Math.min(row.top, b.top);
      row.bottom = Math.max(row.bottom, b.bottom);
    } else rows.push({ ...b, idx: [...b.idx] });
  }

  return rows.map((r) => {
    const idx = r.idx.sort((a, b) => words[a]!.box[0] - words[b]!.box[0]);
    let text = "";
    const starts: number[] = [];
    for (const i of idx) {
      const t = words[i]!.text.trim();
      if (!t) {
        starts.push(text.length);
        continue;
      }
      if (text && !/^[.,:;)%/-]/.test(t) && !/[(₹$#/-]$/.test(text))
        text += " ";
      starts.push(text.length);
      text += t;
    }
    return {
      words: idx,
      text,
      starts,
      top: r.top,
      bottom: r.bottom,
      height: r.bottom - r.top,
    };
  });
}

export function wordsIn(row: Row, from: number, to: number) {
  const out: number[] = [];
  row.words.forEach((w, k) => {
    const s = row.starts[k]!;
    const e = k + 1 < row.starts.length ? row.starts[k + 1]! : row.text.length;
    if (s < to && e > from) out.push(w);
  });
  return out;
}
