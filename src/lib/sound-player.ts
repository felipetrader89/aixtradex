"use client";

import { SOUND_MAP, type SoundLayer } from "@/lib/sound-catalog";

// Tocador dos sons dos avisos (2026-12-05). Um AudioContext só pra página; arquivos de /sounds/*.mp3 baixados na primeira vez
// e guardados na memória. Tudo passa por um compressor (segura os picos e deixa o som "cheio" mesmo alto).
// O navegador só libera som depois do primeiro toque/clique na página: chame unlockAudio() num pointerdown.

let ctx: AudioContext | null = null;
let comp: DynamicsCompressorNode | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();

export function audioCtx() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}
export function unlockAudio() {
  const c = audioCtx();
  if (c && c.state === "suspended") void c.resume().catch(() => {});
}

function bus(c: AudioContext, volume: number) {
  if (!comp) {
    comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 6;
    comp.ratio.value = 5;
    comp.connect(c.destination);
  }
  const g = c.createGain();
  g.gain.value = volume;
  g.connect(comp);
  return g;
}

function load(c: AudioContext, file: string) {
  let p = buffers.get(file);
  if (!p) {
    p = fetch(`/sounds/${file}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .catch(() => {
        buffers.delete(file);
        return null;
      });
    buffers.set(file, p);
  }
  return p;
}

// baixa antes (evita atraso no primeiro aviso)
export function preloadSounds(ids: string[]) {
  const c = audioCtx();
  if (!c) return;
  for (const id of ids) for (const l of SOUND_MAP[id]?.layers ?? []) if (l.file) void load(c, l.file);
}

function tone(c: AudioContext, out: AudioNode, type: OscillatorType, freq: number, start: number, dur: number, vol: number, endFreq?: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

function synth(c: AudioContext, out: AudioNode, kind: NonNullable<SoundLayer["synth"]>, t: number) {
  if (kind === "kaching") {
    const len = Math.floor(c.sampleRate * 0.05);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const noise = c.createBufferSource();
    const hp = c.createBiquadFilter();
    const g = c.createGain();
    hp.type = "highpass";
    hp.frequency.value = 2500;
    g.gain.value = 0.25;
    noise.buffer = buf;
    noise.connect(hp).connect(g).connect(out);
    noise.start(t);
    for (const [fq, s] of [[2637, 0.06], [3520, 0.06], [2637, 0.16], [3951, 0.16]] as const) {
      tone(c, out, "triangle", fq, t + s, 0.7, 0.12);
      tone(c, out, "sine", fq * 2.01, t + s, 0.35, 0.03);
    }
    for (let i = 0; i < 5; i++) tone(c, out, "sine", 4200 + i * 380, t + 0.3 + i * 0.045, 0.12, 0.025);
  } else if (kind === "down") {
    tone(c, out, "triangle", 392, t, 0.28, 0.14, 370);
    tone(c, out, "triangle", 311, t + 0.24, 0.5, 0.13, 262);
  } else if (kind === "chime") {
    [1319, 1661, 1976].forEach((fq, i) => {
      tone(c, out, "sine", fq, t + i * 0.14, 0.9, 0.13);
      tone(c, out, "triangle", fq * 2, t + i * 0.14, 0.4, 0.03);
    });
  } else {
    tone(c, out, "sine", 880, t, 0.18, 0.2);
    tone(c, out, "sine", 1320, t + 0.09, 0.22, 0.14);
  }
}

// Toca um som do catálogo. volume 1 = normal (o admin escolhe; padrão 1,4).
export async function playSound(id: string | null | undefined, volume = 1.4) {
  const def = id ? SOUND_MAP[id] : null;
  if (!def || !def.layers.length) return;
  const c = audioCtx();
  if (!c) return;
  if (c.state === "suspended") await c.resume().catch(() => {});
  const bufs = await Promise.all(def.layers.map((l) => (l.file ? load(c, l.file) : Promise.resolve(null))));
  const out = bus(c, volume);
  const t0 = c.currentTime + 0.03;
  def.layers.forEach((l, i) => {
    const at = t0 + (l.at ?? 0);
    if (l.synth) return synth(c, out, l.synth, at);
    const buf = bufs[i];
    if (!buf) return;
    const src = c.createBufferSource();
    const g = c.createGain();
    src.buffer = buf;
    g.gain.value = l.gain ?? 1;
    const cap = Math.min(buf.duration, l.max ?? 3.5);
    if (buf.duration > cap) {
      g.gain.setValueAtTime(l.gain ?? 1, at + Math.max(0, cap - 0.45));
      g.gain.linearRampToValueAtTime(0.0001, at + cap);
    }
    src.connect(g).connect(out);
    src.start(at);
    src.stop(at + cap + 0.05);
  });
}
