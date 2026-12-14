// NOME DO CLIENTE (2026-11-30): um cadastro entrou com o nome "—" (o login só pede o email). Regra única usada no
// "Complete seu cadastro" do painel e no checkout: nome e sobrenome de verdade, só letras (qualquer idioma), espaço,
// apóstrofo, ponto e hífen; pelo menos 2 palavras com 2+ letras e sem letra repetida sozinha ("aa bb", "x x" não passam).

export const NAME_MAX = 80;

export function cleanName(raw: string | null | undefined) {
  // 2026-12-14: apóstrofos de celular/hebraico (’ ‘ ʼ ´ ` ׳ ״) viram ' - antes "O’Brien" travava o formulário
  return (raw ?? "").normalize("NFC").replace(/[’‘ʼ´`׳]/g, "'").replace(/״/g, '"').replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
}

export function isValidFullName(raw: string | null | undefined) {
  const s = cleanName(raw);
  if (!/^[\p{L}\p{M}'". \-]+$/u.test(s)) return false;
  // chinês, japonês e coreano escrevem o nome inteiro sem espaço: basta ter 2+ caracteres
  if (/[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(s)) return (s.match(/\p{L}/gu) ?? []).length >= 2;
  if (s.length < 5) return false;
  const words = s.split(" ").filter((w) => {
    const letters = (w.toLowerCase().match(/\p{L}/gu) ?? []) as string[];
    return letters.length >= 2 && new Set(letters).size >= 2;
  });
  return words.length >= 2;
}
