"use client";

import { useEffect } from "react";

// 2026-12-05 (pedido do Alesson): TODA tabela do painel (admin e cliente) ordena clicando no título da coluna.
// 1º clique = do menor pro maior (A→Z), 2º = do maior pro menor (Z→A), 3º = volta à ordem original.
// Entende números no formato do Brasil e dos EUA ($1.234,56 / 1,234.56 / +12,5% / −3), datas 05/12/2026 14:30, "há 5 min" e texto.
// Montado uma vez no PanelShell; vigia a página e prepara as tabelas novas sozinho. Tabela que não deve ordenar: data-nosort.

type Dir = 1 | -1 | 0;
const STATE = new WeakMap<HTMLTableElement, { col: number; dir: Dir }>();
let busy = false;

function num(raw: string): number | null {
  const s = raw.replace(/[−–]/g, "-").replace(/\s/g, "");
  const m = /^[^\d+-]{0,3}([+-]?)[^\d]{0,2}(\d[\d.,]*)/.exec(s);
  if (!m) return null;
  let t = m[2].replace(/[.,]$/, "");
  const dots = (t.match(/\./g) ?? []).length;
  const commas = (t.match(/,/g) ?? []).length;
  if (dots && commas) t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (commas) t = commas === 1 && !/,\d{3}$/.test(t) ? t.replace(",", ".") : t.replace(/,/g, "");
  else if (dots > 1 || /^[1-9]\d{0,2}\.\d{3}$/.test(t)) t = t.replace(/\./g, "");
  const v = Number(t);
  if (!Number.isFinite(v)) return null;
  // número "solto" no começo de um texto longo (ex. "3 contas ativas") ainda vale; texto que só começa com letra não
  return m[1] === "-" ? -v : v;
}

function when(raw: string): number | null {
  const d = /(\d{2})\/(\d{2})(?:\/(\d{2,4}))?(?:,?\s*(\d{1,2}):(\d{2}))?/.exec(raw);
  if (d && (d[3] || d[4])) {
    const y = d[3] ? (d[3].length === 2 ? 2000 + Number(d[3]) : Number(d[3])) : new Date().getFullYear();
    return new Date(y, Number(d[2]) - 1, Number(d[1]), Number(d[4] ?? 0), Number(d[5] ?? 0)).getTime();
  }
  const r = /(?:há|ha|hace)\s*(\d+)\s*(s|seg|min|h|d|dia|sem|m[eê]s)/i.exec(raw) ?? /(\d+)\s*(s|min|h|d)\s*(?:ago|atrás)/i.exec(raw);
  if (r) {
    const u = r[2].toLowerCase();
    const mult = u.startsWith("s") && u !== "sem" ? 1 : u === "min" ? 60 : u === "h" ? 3600 : u.startsWith("d") ? 86400 : u === "sem" ? 604800 : 2592000;
    return Date.now() - Number(r[1]) * mult * 1000;
  }
  if (/^(agora|now|ahora|online)/i.test(raw.trim())) return Date.now();
  return null;
}

const text = (c: Element | undefined) => ((c as HTMLElement | undefined)?.dataset?.sort ?? c?.textContent ?? "").trim();

function cellAt(row: HTMLTableRowElement, col: number) {
  let x = 0;
  for (const c of Array.from(row.cells)) {
    if (col >= x && col < x + c.colSpan) return c;
    x += c.colSpan;
  }
  return undefined;
}

function sortTable(table: HTMLTableElement) {
  const st = STATE.get(table);
  const body = table.tBodies[0];
  if (!st || !body) return;
  const rows = Array.from(body.rows);
  // linhas "de aviso" (uma célula ocupando tudo, ex. "Nada aqui") e linhas-detalhe ficam no fim / grudadas
  const normal = rows.filter((r) => !(r.cells.length === 1 && r.cells[0].colSpan > 1));
  const rest = rows.filter((r) => !normal.includes(r));
  normal.forEach((r, i) => {
    if (!r.dataset.sortI) r.dataset.sortI = String(i);
  });
  let ordered: HTMLTableRowElement[];
  if (st.dir === 0) ordered = [...normal].sort((a, b) => Number(a.dataset.sortI) - Number(b.dataset.sortI));
  else {
    const vals = normal.map((r) => text(cellAt(r, st.col)));
    const filled = vals.filter((v) => v && v !== "—" && v !== "-");
    const dates = filled.filter((v) => when(v) !== null).length;
    const nums = filled.filter((v) => num(v) !== null).length;
    const kind = filled.length && dates >= filled.length * 0.6 ? "date" : filled.length && nums >= filled.length * 0.6 ? "num" : "text";
    const keyed = normal.map((r, i) => {
      const v = vals[i];
      const k = !v || v === "—" || v === "-" ? null : kind === "date" ? when(v) : kind === "num" ? num(v) : v.toLocaleLowerCase("pt-BR");
      return { r, k };
    });
    keyed.sort((a, b) => {
      if (a.k === null && b.k === null) return 0;
      if (a.k === null) return 1;
      if (b.k === null) return -1;
      const c = typeof a.k === "number" && typeof b.k === "number" ? a.k - b.k : String(a.k).localeCompare(String(b.k), "pt-BR", { numeric: true });
      return c * st.dir;
    });
    ordered = keyed.map((x) => x.r);
  }
  busy = true;
  for (const r of [...ordered, ...rest]) body.appendChild(r);
  busy = false;
  // setinha no título
  const head = table.tHead?.rows[table.tHead.rows.length - 1];
  if (head)
    for (const th of Array.from(head.cells)) {
      const mark = th.querySelector<HTMLElement>("[data-sort-mark]");
      if (mark) mark.textContent = Number(th.dataset.sortCol) === st.col && st.dir ? (st.dir === 1 ? " ▲" : " ▼") : " ↕";
      if (mark) mark.style.opacity = Number(th.dataset.sortCol) === st.col && st.dir ? "1" : "0.35";
    }
}

function prepare(table: HTMLTableElement) {
  if (table.dataset.sortReady || table.dataset.nosort !== undefined || !table.tHead || !table.tBodies[0]) return;
  const head = table.tHead.rows[table.tHead.rows.length - 1];
  if (!head || table.tBodies[0].rows.length < 2) return;
  table.dataset.sortReady = "1";
  let x = 0;
  for (const th of Array.from(head.cells)) {
    const col = x;
    x += th.colSpan;
    if (!th.textContent?.trim() || th.querySelector("input,button,a,select")) continue;
    th.dataset.sortCol = String(col);
    th.style.cursor = "pointer";
    th.style.userSelect = "none";
    th.title = "Clique pra ordenar";
    const mark = document.createElement("span");
    mark.dataset.sortMark = "1";
    mark.textContent = " ↕";
    mark.style.opacity = "0.35";
    mark.style.fontSize = "0.85em";
    th.appendChild(mark);
    th.addEventListener("click", () => {
      const cur = STATE.get(table);
      const dir: Dir = cur && cur.col === col ? (cur.dir === 1 ? -1 : cur.dir === -1 ? 0 : 1) : 1;
      STATE.set(table, { col, dir });
      sortTable(table);
    });
  }
  // a página remontou as linhas (atualização ao vivo): reaplica a ordem escolhida
  new MutationObserver(() => {
    if (busy) return;
    const st = STATE.get(table);
    if (st && st.dir !== 0) {
      for (const r of Array.from(table.tBodies[0]?.rows ?? [])) delete r.dataset.sortI;
      sortTable(table);
    }
  }).observe(table.tBodies[0], { childList: true });
}

export function TableSorter() {
  useEffect(() => {
    const scan = () => document.querySelectorAll<HTMLTableElement>("main table, table[data-sortable]").forEach(prepare);
    scan();
    let t: ReturnType<typeof setTimeout> | null = null;
    const obs = new MutationObserver(() => {
      if (busy || t) return;
      t = setTimeout(() => {
        t = null;
        scan();
      }, 250);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    return () => {
      obs.disconnect();
      if (t) clearTimeout(t);
    };
  }, []);
  return null;
}
