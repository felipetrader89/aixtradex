// 2026-12-14 (v8): conferência das 40 estratégias antes do lançamento - cada estratégia x ativo do banco v8 passa pela validação
// do portal (validateConfig), pela linha que o robô recebe (pairPayload: chaves conhecidas, sem chave repetida) e pela trava de versão
// (robotNeeds = 7.9.22). Também confere as configurações inteiras das demos (arquivo JSON do banco, opcional).
// Uso: npx tsx scripts/v8-validate.ts [demos.json]
import { readFileSync } from "node:fs";
import { STRATEGY_BANK, bankParams, bankForRobot } from "../src/lib/strategy-bank";
import { validateConfig, pairPayload, robotNeeds } from "../src/lib/robot-settings";
import { DEFAULT_PAIR, ROBOT_SYMBOLS } from "../src/lib/robot-options";
import { engineDef } from "../src/lib/engines";

const ALLOWED = new Set(["US30", "US100", "USTEC", "US500", "GER40", "DE30", "DE40", "XTIUSD", "USOIL", "XAGUSD", "BTCUSD", "ETHUSD", "GBPJPY", "EURJPY", "NAS100", "XBRUSD", "UKOIL"]);
const base = (pairs: Record<string, unknown>) => ({
  symbols: Object.keys(pairs).slice(0, 20), pairs: { ...Object.fromEntries(ROBOT_SYMBOLS.map((s) => [s, DEFAULT_PAIR])), ...pairs },
  dailyGoalPct: 0, dailyLossPct: 0, maxPositions: 300, ddPct: 0, startHour: 0, endHour: 24, days: [0, 1, 2, 3, 4, 5, 6],
  newsFilter: false, newsMedium: false, newsBefore: 30, newsAfter: 30, newsClose: 0,
});
let bad = 0, n = 0;
const v8 = STRATEGY_BANK.filter((s) => s.id.startsWith("v8-"));
console.log(`banco v8: ${v8.length} estratégias | banco do robô v8: ${bankForRobot(true).length} | robô antigo: ${bankForRobot(false).length}`);
const engines = new Map<number, number>();
for (const s of v8) {
  if (!s.symbols.length) { console.log("SEM ATIVO", s.id); bad++; }
  for (const sym of s.symbols) {
    n++;
    const p = bankParams(s, sym);
    engines.set(p.engine ?? 0, (engines.get(p.engine ?? 0) ?? 0) + 1);
    const err = validateConfig(base({ [sym]: p }) as never, true, ALLOWED);
    const line = pairPayload(p);
    const keys = line.split(",").map((x) => x.split(":")[0]);
    const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
    const need = robotNeeds(p);
    const probs = [
      err && `validação=${err}`,
      dup.length && `chave repetida ${dup.join("/")}`,
      (!need || need.join(".") !== "7.9.22") && `versão=${need?.join(".")}`,
      (p.engine ?? 0) < 14 && `motor ${p.engine} (<14)`,
      engineDef(p.engine).id !== p.engine && `motor ${p.engine} fora da lista`,
      !p.recipe || !Object.keys(p.recipe).length ? "sem receita" : null,
      // stop: sk x ATR, ou o motor manda o preço (17 com e7 bit1 = além da vela do rompimento; 25 Ásia sempre; 15 grade = stop da cesta)
      !(p.recipe?.sk ?? 0) && !(p.engine === 17 && ((p.recipe?.e7 ?? 0) & 1)) && p.engine !== 25 && p.engine !== 15 && "sem stop",
      line.length > 1500 && `linha longa ${line.length}`,
    ].filter(Boolean);
    if (probs.length) { bad++; console.log(`FALHA ${s.id} ${sym}: ${probs.join(" | ")}`); }
  }
}
console.log(`motores: ${[...engines].sort((a, b) => a[0] - b[0]).map(([e, c]) => `${e}x${c}`).join(" ")}`);
console.log(`${n} configurações, ${bad} com problema`);
if (process.argv[2]) {
  const demos = JSON.parse(readFileSync(process.argv[2], "utf8")) as Record<string, Record<string, unknown>>;
  for (const [login, c] of Object.entries(demos)) {
    const full = { ...base({}), ...c, pairs: { ...Object.fromEntries(ROBOT_SYMBOLS.map((s) => [s, DEFAULT_PAIR])), ...(c.pairs as object) } };
    const err = validateConfig(full as never, true, ALLOWED);
    const slots = Object.keys((c.slots as object) ?? {}).length + 1;
    console.log(`demo ${login}: ${slots} estratégias -> ${err ? "ERRO " + err : "ok"}`);
    if (err) bad++;
  }
}
process.exit(bad ? 1 : 0);
