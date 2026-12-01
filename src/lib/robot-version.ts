// "PULSE RS v7.9.4" → compara com a versão mínima (robô sem versão = antigo)
export function robotAtLeast(v: string | null | undefined, min: number[]) {
  const m = /v(\d+)\.(\d+)(?:\.(\d+))?/.exec(v ?? "");
  if (!m) return false;
  const got = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  for (let i = 0; i < 3; i++) if (got[i] !== min[i]) return got[i] > min[i];
  return true;
}
