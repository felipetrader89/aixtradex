import "server-only";
import { V8_BANK } from "@/lib/strategy-bank-v8";
import { familyOf, type V8Family } from "@/lib/v8-public";

// Ai X ACADEMY (2026-12-15, pedido do Alesson): minicursos, cursos e artigos que EXPLICAM as estratégias, como tutorial.
// As aulas das estratégias saem das 40 aprovadas no laboratório (lib/strategy-bank-v8.ts: como entra, ponto fraco e provas) -
// estratégia nova aprovada já vira aula sozinha. Os artigos e minicursos ficam nos textos (Academy.guides / Academy.courses).
// Nada de nome de fonte (vídeo, canal, outro robô) - regra do Alesson.
type L = { pt: string; en: string; es: string };
export type Lesson = { id: string; slug: string; family: V8Family; name: L; how: L; weak: L; proof: L; assets: string[]; best: { sym: string; tf: string; rpm: number | null; opm: number | null } | null };

export const FAMILIES: V8Family[] = ["trend", "breakout", "reversal", "liquidity", "special"];
export const GUIDES = ["r-unit", "risk", "news-spike"] as const;
export type GuideKey = (typeof GUIDES)[number];

const slugOf = (id: string) => id.replace(/^v8-/, "");

export function lessons(): Lesson[] {
  return V8_BANK.map((e) => ({
    id: e.id,
    slug: slugOf(e.id),
    family: familyOf(e.id),
    name: e.name,
    how: e.how,
    weak: e.weak,
    proof: e.proof,
    assets: Object.keys(e.perSymbol),
    best: e.stats?.best ?? null,
  })).sort((a, b) => FAMILIES.indexOf(a.family) - FAMILIES.indexOf(b.family) || a.name.pt.localeCompare(b.name.pt));
}

export const lessonBySlug = (slug: string) => lessons().find((l) => l.slug === slug) ?? null;
export const pick = (l: L, locale: string) => (locale === "en" || locale === "es" ? l[locale] : l.pt);
