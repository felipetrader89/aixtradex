import "server-only";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// 18/12 (Alesson): PÔSTER dos posts do bot no Telegram - imagem 1080x1080 gerada no nosso servidor com os NÚMEROS REAIS do banco
// (sem IA, sem foto inventada). Um modelo só, flexível: faixa de cima (logo + assunto), título, número grande, linhas e o convite.
// Sem emoji na imagem (a fonte não desenha) - emoji fica só na legenda.
export type PosterTone = "up" | "down" | "flat" | "gold";
export type PosterRow = { label: string; sub?: string; value: string; tone?: PosterTone };
export type Poster = {
  eyebrow: string;
  title: string;
  hero?: { value: string; label: string; tone?: PosterTone };
  rows?: PosterRow[];
  chips?: string[];
  note?: string;
  cta: string;
  risk?: string;
};

const C = { bg: "#0b1929", bg2: "#0f2236", line: "rgba(255,255,255,0.10)", ink: "#f3f7fb", dim: "#8fa3b8", accent: "#33d6a0", down: "#ff6b6b", gold: "#f2c14e" };
const toneColor = (t?: PosterTone) => (t === "up" ? C.accent : t === "down" ? C.down : t === "gold" ? C.gold : C.ink);

let assets: Promise<{ logo: string; fonts: { name: string; data: Buffer; weight: 500 | 700 | 900; style: "normal" }[] }> | null = null;
function loadAssets() {
  assets ??= (async () => {
    const root = process.cwd();
    const [logo, f5, f7, f9] = await Promise.all([
      readFile(join(root, "public/identidade/ai_x_tradex_logo_transparente_2x.png")),
      readFile(join(root, "assets/fonts/inter-500.woff")),
      readFile(join(root, "assets/fonts/inter-700.woff")),
      readFile(join(root, "assets/fonts/inter-900.woff")),
    ]);
    return {
      logo: `data:image/png;base64,${logo.toString("base64")}`,
      fonts: [
        { name: "Inter", data: f5, weight: 500 as const, style: "normal" as const },
        { name: "Inter", data: f7, weight: 700 as const, style: "normal" as const },
        { name: "Inter", data: f9, weight: 900 as const, style: "normal" as const },
      ],
    };
  })();
  return assets;
}

// velas de fundo (sempre as mesmas pro mesmo título - nada aleatório entre um post e outro)
function candles(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 1000) / 1000;
  let y = 0.5;
  return Array.from({ length: 26 }, (_, i) => {
    const o = y;
    y = Math.min(0.85, Math.max(0.15, y + (rnd() - 0.47) * 0.14));
    const top = Math.max(o, y) + rnd() * 0.05;
    const bot = Math.min(o, y) - rnd() * 0.05;
    return { x: 24 + i * 40, up: y >= o, body: [Math.min(o, y), Math.max(o, y)] as const, wick: [bot, top] as const };
  });
}

export async function renderPoster(p: Poster): Promise<Buffer> {
  const { logo, fonts } = await loadAssets();
  const rows = (p.rows ?? []).slice(0, 6);
  const big = rows.length <= 3;
  // pôster com pouco texto (Comece aqui, alvo batido, dica, aula): conteúdo no meio e as velas maiores embaixo
  const sparse = rows.length === 0;
  const cy = sparse ? 600 : 700;
  const ch = sparse ? 380 : 300;
  const up = sparse ? "rgba(51,214,160,0.30)" : "rgba(51,214,160,0.16)";
  const dn = sparse ? "rgba(255,107,107,0.24)" : "rgba(255,107,107,0.13)";
  const img = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, fontFamily: "Inter", color: C.ink, position: "relative" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1080, display: "flex", backgroundImage: "radial-gradient(circle at 85% 8%, rgba(51,214,160,0.22), rgba(11,25,41,0) 46%), radial-gradient(circle at 0% 100%, rgba(51,214,160,0.10), rgba(11,25,41,0) 40%)" }} />
        {candles(p.title).map((c, i) => (
          <div key={i} style={{ position: "absolute", left: c.x, top: cy, width: 22, height: ch, display: "flex" }}>
            <div style={{ position: "absolute", left: 10, top: (1 - c.wick[1]) * ch, width: 2, height: Math.max(4, (c.wick[1] - c.wick[0]) * ch), background: c.up ? up : dn }} />
            <div style={{ position: "absolute", left: 3, top: (1 - c.body[1]) * ch, width: 16, height: Math.max(4, (c.body[1] - c.body[0]) * ch), borderRadius: 3, background: c.up ? up : dn }} />
          </div>
        ))}
        <div style={{ display: "flex", flexDirection: "column", padding: "56px 72px 0", flex: 1, position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} width={236} height={72} alt="" />
            <div style={{ display: "flex", padding: "10px 20px", borderRadius: 999, border: `2px solid ${C.accent}`, color: C.accent, fontSize: 22, fontWeight: 700, letterSpacing: 3 }}>{p.eyebrow.toUpperCase()}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: sparse ? "center" : "flex-start", paddingBottom: sparse ? 170 : 0 }}>
          <div style={{ display: "flex", marginTop: sparse ? 0 : 44, fontSize: p.title.length > 34 || (p.title.length > 24 && p.hero && rows.length > 0) ? (sparse ? 66 : 56) : sparse ? 84 : 70, fontWeight: 900, lineHeight: 1.04, letterSpacing: -2 }}>{p.title}</div>
          {p.hero && (
            <div style={{ display: "flex", alignItems: "flex-end", gap: 22, marginTop: 26 }}>
              <div style={{ display: "flex", fontSize: p.hero.value.length > 8 ? 120 : 150, fontWeight: 900, lineHeight: 1, letterSpacing: -5, color: toneColor(p.hero.tone ?? "up") }}>{p.hero.value}</div>
              <div style={{ display: "flex", maxWidth: 360, fontSize: 26, fontWeight: 700, color: C.dim, paddingBottom: 14, lineHeight: 1.25 }}>{p.hero.label}</div>
            </div>
          )}
          {rows.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", marginTop: p.hero ? 30 : 40, borderTop: `2px solid ${C.line}` }}>
              {rows.map((r, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: big ? (p.hero ? "15px 0" : "22px 0") : "15px 0", borderBottom: `2px solid ${C.line}` }}>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <div style={{ display: "flex", fontSize: big ? 36 : 31, fontWeight: 700 }}>{r.label}</div>
                    {r.sub ? <div style={{ display: "flex", fontSize: 21, fontWeight: 500, color: C.dim, marginTop: 2 }}>{r.sub}</div> : null}
                  </div>
                  <div style={{ display: "flex", fontSize: big ? 40 : 33, fontWeight: 900, color: toneColor(r.tone) }}>{r.value}</div>
                </div>
              ))}
            </div>
          )}
          {p.chips && p.chips.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 26 }}>
              {p.chips.slice(0, 6).map((c, i) => (
                <div key={i} style={{ display: "flex", padding: sparse ? "12px 22px" : "10px 18px", borderRadius: 12, background: "rgba(51,214,160,0.12)", color: C.accent, fontSize: sparse ? 28 : 24, fontWeight: 700 }}>{c}</div>
              ))}
            </div>
          )}
          {p.note ? <div style={{ display: "flex", marginTop: 26, fontSize: sparse ? 32 : 28, fontWeight: 500, color: C.dim, lineHeight: 1.35 }}>{p.note}</div> : null}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "0 72px 40px", position: "relative" }}>
          <div style={{ display: "flex", padding: "20px 40px", borderRadius: 999, background: C.accent, color: C.bg, fontSize: 32, fontWeight: 900 }}>{p.cta}</div>
          {p.risk ? <div style={{ display: "flex", marginTop: 16, fontSize: 18, fontWeight: 500, color: C.dim, textAlign: "center" }}>{p.risk}</div> : null}
        </div>
      </div>
    ),
    { width: 1080, height: 1080, fonts }
  );
  return Buffer.from(await img.arrayBuffer());
}
