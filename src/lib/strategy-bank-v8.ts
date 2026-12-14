// GERADO por aix-lab/v8/make_bank.py em 2026-12-14 09:47 - não editar à mão.
// v8 (robô v7.9.22): as estratégias aprovadas no Ai X Cortex com a configuração aprovada de CADA ativo (laboratório 2024-2026
// com custo, ajuste 2024-25 + prova 2026, os 3 anos positivos). Receita = chaves do robô (ea/AiXTradeX_Recipes.mqh).
import type { PairParams } from "@/lib/robot-options";
type L = { pt: string; en: string; es: string };
export type V8Entry = { id: string; cortex: string; replaces: string | null; room: boolean; name: L; how: L; weak: L; proof: L; stats?: { assets: number; opm: number | null; best: { sym: string; tf: string; rpm: number | null; opm: number | null } }; perSymbol: Record<string, Partial<PairParams>> };
export const V8_BANK: V8Entry[] = [
 {
  "id": "v8-gold-pdhl",
  "cortex": "gold-pdhl",
  "replaces": "gold-pdhl",
  "name": {
   "pt": "Máxima/mínima de ontem",
   "en": "Yesterday's high/low",
   "es": "Máximo/mínimo de ayer"
  },
  "how": {
   "pt": "Opera a máxima e a mínima do dia anterior: rompimento (vela fecha além vindo de dentro) ou rejeição (fura e fecha de volta com corpo a favor), com o filtro de tendência e horário aprovado em cada ativo.",
   "en": "Trades the previous day's high and low: breakout (candle closes beyond from inside) or rejection (pierces and closes back with a body in favor), with the trend and hour filter approved for each asset.",
   "es": "Opera el máximo y el mínimo del día anterior: ruptura (la vela cierra más allá viniendo de adentro) o rechazo (perfora y cierra de vuelta con cuerpo a favor), con el filtro de tendencia y horario aprobado en cada activo."
  },
  "weak": {
   "pt": "Rompimento falso. Tratado com: tendência a favor e só o 1º sinal do dia onde o teste mostrou que ajuda.",
   "en": "False breakouts. Handled with: trend in favor and only the 1st signal of the day where the test showed it helps.",
   "es": "Rupturas falsas. Tratado con: tendencia a favor y solo la 1ª señal del día donde la prueba mostró que ayuda."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 11 ativos aprovados. Melhores por mês: XAUUSD M5 10,1 op +2,8R, GER40 M30 6,2 op +1,9R, US30 M30 5,5 op +1,6R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 11 approved assets. Best per month: XAUUSD M5 10.1 op +2.8R, GER40 M30 6.2 op +1.9R, US30 M30 5.5 op +1.6R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 11 activos aprobados. Mejores por mes: XAUUSD M5 10,1 op +2,8R, GER40 M30 6,2 op +1,9R, US30 M30 5,5 op +1,6R."
  },
  "stats": {
   "assets": 11,
   "opm": 52.9,
   "best": {
    "sym": "XAUUSD",
    "tf": "M5",
    "rpm": 2.8,
    "opm": 10.1
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 28,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 2,
     "e5": 1,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "US30": {
    "engine": 28,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 1,
     "e5": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "GBPJPY": {
    "engine": 28,
    "trendTf": 15,
    "pairStartHour": 0,
    "pairEndHour": 7,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 2,
     "e5": 1,
     "tm": 3,
     "sk": 20,
     "tk": 20,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 28,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 2,
     "e5": 0,
     "tm": 3,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 28,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 7,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 2,
     "e5": 0,
     "tm": 3,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 28,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 2,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 2,
     "e5": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 28,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 2,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 2,
     "e5": 1,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "AUDUSD": {
    "engine": 28,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 1,
     "e5": 1,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "XTIUSD": {
    "engine": 28,
    "trendTf": 15,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 2,
     "e5": 0,
     "tm": 3,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 10,
     "tk": 20,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 28,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 7,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 2,
     "e5": 0,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   },
   "NZDUSD": {
    "engine": 28,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 7,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 2,
     "e5": 1,
     "tm": 3,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-impulse-trend",
  "cortex": "impulse-trend",
  "replaces": "impulse-trend",
  "name": {
   "pt": "Impulso a favor da tendência",
   "en": "Trend impulse",
   "es": "Impulso a favor de la tendencia"
  },
  "how": {
   "pt": "Vela forte (corpo de 0,7 a 1,5 ATR, fechando na ponta) que rompe as últimas velas, sempre a favor da tendência do M15 e com a tendência maior (H1 ou D1) travada.",
   "en": "A strong candle (0.7-1.5 ATR body, closing at the extreme) breaking the last candles, always with the M15 trend and the higher trend (H1 or D1) locked.",
   "es": "Vela fuerte (cuerpo de 0,7 a 1,5 ATR, cerrando en el extremo) que rompe las últimas velas, siempre a favor de la tendencia de M15 y con la tendencia mayor (H1 o D1) trabada."
  },
  "weak": {
   "pt": "Entrar no fim do movimento. Tratado com: tendência maior obrigatória e volatilidade na faixa normal.",
   "en": "Entering at the end of the move. Handled with: mandatory higher trend and volatility in the normal range.",
   "es": "Entrar al final del movimiento. Tratado con: tendencia mayor obligatoria y volatilidad en el rango normal."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 14 ativos aprovados. Melhores por mês: XAUUSD M30 15,0 op +4,8R, US30 M30 11,1 op +4,3R, NAS100 M1 8,8 op +3,5R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 14 approved assets. Best per month: XAUUSD M30 15.0 op +4.8R, US30 M30 11.1 op +4.3R, NAS100 M1 8.8 op +3.5R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 14 activos aprobados. Mejores por mes: XAUUSD M30 15,0 op +4,8R, US30 M30 11,1 op +4,3R, NAS100 M1 8,8 op +3,5R."
  },
  "stats": {
   "assets": 14,
   "opm": 105.8,
   "best": {
    "sym": "XAUUSD",
    "tf": "M30",
    "rpm": 4.8,
    "opm": 15.0
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 30,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 7,
     "e5": 3,
     "qa": 4,
     "qt": 5,
     "qn": 10,
     "qx": 0,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 6,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 12,
    "pairEndHour": 18,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 10,
     "e5": 6,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 2,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 6,
     "tm": 3,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 15,
     "e5": 6,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 2,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 6,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 2,
     "qa": 4,
     "qt": 5,
     "qn": 10,
     "qx": 0,
     "tm": 3,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 12,
    "pairEndHour": 18,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 10,
     "e5": 12,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 2,
     "tm": 3,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "XAGUSD": {
    "engine": 30,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 15,
     "e5": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 30,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 10,
     "e5": 12,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 30,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 18,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 7,
     "e5": 3,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 2,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 30,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 4,
     "qt": 5,
     "qn": 10,
     "qx": 0,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 30,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 18,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 10,
     "e5": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "EURJPY": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 15,
     "e5": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 4,
     "qt": 5,
     "qn": 10,
     "qx": 0,
     "tm": 3,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 30,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 15,
     "e5": 6,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 1,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-rsi-extreme-gold",
  "cortex": "rsi-extreme-gold",
  "replaces": "rsi-extreme-gold",
  "name": {
   "pt": "RSI extremo",
   "en": "Extreme RSI",
   "es": "RSI extremo"
  },
  "how": {
   "pt": "RSI curto (5) sai da zona extrema (85/15 ou 90/10) com o RSI do H1 também esticado: reversão rápida.",
   "en": "Short RSI (5) leaves the extreme zone (85/15 or 90/10) with the H1 RSI also stretched: quick reversal.",
   "es": "RSI corto (5) sale de la zona extrema (85/15 o 90/10) con el RSI de H1 también estirado: reversión rápida."
  },
  "weak": {
   "pt": "Tendência forte continua esticada. Tratado com: confirmação do H1 e trava contra ADX subindo.",
   "en": "Strong trends stay stretched. Handled with: H1 confirmation and a lock against rising ADX.",
   "es": "La tendencia fuerte sigue estirada. Tratado con: confirmación de H1 y traba contra ADX subiendo."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 8 ativos aprovados. Melhores por mês: GBPJPY M1 4,6 op +2,5R, US30 M30 6,5 op +2,0R, BTCUSD H1 3,5 op +1,5R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 8 approved assets. Best per month: GBPJPY M1 4.6 op +2.5R, US30 M30 6.5 op +2.0R, BTCUSD H1 3.5 op +1.5R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 8 activos aprobados. Mejores por mes: GBPJPY M1 4,6 op +2,5R, US30 M30 6,5 op +2,0R, BTCUSD H1 3,5 op +1,5R."
  },
  "stats": {
   "assets": 8,
   "opm": 34.7,
   "best": {
    "sym": "GBPJPY",
    "tf": "M1",
    "rpm": 2.5,
    "opm": 4.6
   }
  },
  "perSymbol": {
   "US30": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e5": 15,
     "e6": 0,
     "hh": 70,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 20,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 5,
     "e5": 15,
     "e6": 0,
     "hh": 70,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 10,
     "e6": 0,
     "hh": 75,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 20,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "GBPJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 5,
     "e5": 15,
     "e6": 0,
     "hh": 70,
     "aa": 5,
     "ap": 14,
     "av": 30,
     "am": 6,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 5,
     "e5": 15,
     "e6": 0,
     "hh": 70,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 20,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 5,
     "e5": 10,
     "e6": 0,
     "hh": 70,
     "aa": 5,
     "ap": 14,
     "av": 30,
     "am": 6,
     "qa": 1,
     "qt": 15,
     "qn": 0,
     "qx": 12,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 5,
     "e5": 15,
     "e6": 0,
     "hh": 70,
     "aa": 5,
     "ap": 14,
     "av": 30,
     "am": 6,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 20,
     "sk": 10,
     "tk": 20,
     "tl": 0
    }
   },
   "XAUUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 5,
     "e5": 10,
     "e6": 0,
     "hh": 75,
     "qa": 1,
     "qt": 15,
     "qn": 0,
     "qx": 12,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-index-scalper",
  "cortex": "index-scalper",
  "replaces": "index-scalper",
  "name": {
   "pt": "Scalper de índices",
   "en": "Index scalper",
   "es": "Scalper de índices"
  },
  "how": {
   "pt": "RSI rápido (3 ou 5) cruza a linha do meio a favor do movimento, com força do ADX e longe de topo/fundo contra.",
   "en": "Fast RSI (3 or 5) crosses the middle line in the direction of the move, with ADX strength and away from opposing highs/lows.",
   "es": "RSI rápido (3 o 5) cruza la línea del medio a favor del movimiento, con fuerza del ADX y lejos de máximos/mínimos en contra."
  },
  "weak": {
   "pt": "Muitas operações pequenas pagam custo. Tratado com: só os ativos e horários em que o custo cabe.",
   "en": "Many small trades pay costs. Handled with: only assets and hours where the cost fits.",
   "es": "Muchas operaciones pequeñas pagan costos. Tratado con: solo los activos y horarios donde el costo cabe."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 16 ativos aprovados. Melhores por mês: US30 M5 32,9 op +4,4R, GER40 M30 25,2 op +3,3R, XAUUSD H1 15,7 op +2,9R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 16 approved assets. Best per month: US30 M5 32.9 op +4.4R, GER40 M30 25.2 op +3.3R, XAUUSD H1 15.7 op +2.9R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 16 activos aprobados. Mejores por mes: US30 M5 32,9 op +4,4R, GER40 M30 25,2 op +3,3R, XAUUSD H1 15,7 op +2,9R."
  },
  "stats": {
   "assets": 16,
   "opm": 180.5,
   "best": {
    "sym": "US30",
    "tf": "M5",
    "rpm": 4.4,
    "opm": 32.9
   }
  },
  "perSymbol": {
   "US30": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 3,
     "e5": 50,
     "e6": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 3,
     "lz": 2,
     "lk": 14,
     "ld": 10,
     "qa": 2,
     "qt": 15,
     "qn": 1,
     "qx": 14,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e5": 40,
     "e6": 1,
     "sk": 30,
     "tk": 20,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e5": 40,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "lz": 2,
     "lk": 14,
     "ld": 10,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "XAUUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 45,
     "e6": 1,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "US500": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 5,
     "e5": 50,
     "e6": 1,
     "aa": 1,
     "ap": 5,
     "av": 20,
     "am": 4,
     "tm": 1,
     "qa": 2,
     "qt": 15,
     "qn": 1,
     "qx": 14,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 13,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 50,
     "e6": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 2,
     "qt": 15,
     "qn": 1,
     "qx": 14,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "XTIUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 45,
     "e6": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 45,
     "e6": 1,
     "qa": 2,
     "qt": 15,
     "qn": 1,
     "qx": 14,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 13,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 50,
     "e6": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 2,
     "qt": 15,
     "qn": 1,
     "qx": 14,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "AUDUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e5": 50,
     "e6": 1,
     "aa": 1,
     "ap": 5,
     "av": 20,
     "am": 4,
     "lz": 2,
     "lk": 14,
     "ld": 10,
     "qa": 2,
     "qt": 15,
     "qn": 1,
     "qx": 14,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "XAGUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 40,
     "e6": 1,
     "sk": 30,
     "tk": 20,
     "tl": 1
    }
   },
   "GBPUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 13,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 3,
     "e5": 45,
     "e6": 1,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "qa": 2,
     "qt": 15,
     "qn": 1,
     "qx": 14,
     "sk": 10,
     "tk": 20,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 13,
    "pairEndHour": 20,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 5,
     "e5": 45,
     "e6": 1,
     "tm": 1,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 50,
     "e6": 1,
     "aa": 1,
     "ap": 5,
     "av": 20,
     "am": 4,
     "tm": 1,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "GBPJPY": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 3,
     "e5": 50,
     "e6": 1,
     "tm": 1,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "qa": 2,
     "qt": 15,
     "qn": 1,
     "qx": 14,
     "sk": 20,
     "tk": 20,
     "tl": 0
    }
   },
   "USDCHF": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 13,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 3,
     "e5": 45,
     "e6": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 3,
     "tm": 1,
     "sk": 30,
     "tk": 10,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-zone-reversal",
  "cortex": "zone-reversal",
  "replaces": "zone-reversal",
  "name": {
   "pt": "Reversão em suporte e resistência",
   "en": "Support/resistance reversal",
   "es": "Reversión en soporte y resistencia"
  },
  "how": {
   "pt": "RSI entra na zona de reversão perto de um topo/fundo dos tempos maiores (M15 até semanal) e o preço volta.",
   "en": "RSI enters the reversal zone near a higher-timeframe high/low (M15 up to weekly) and price turns.",
   "es": "El RSI entra en la zona de reversión cerca de un máximo/mínimo de temporalidades mayores (M15 hasta semanal) y el precio vuelve."
  },
  "weak": {
   "pt": "O nível rompe. Tratado com: trava contra tendência forte (ADX) e stop pela volatilidade.",
   "en": "The level breaks. Handled with: a lock against strong trends (ADX) and a volatility stop.",
   "es": "El nivel se rompe. Tratado con: traba contra tendencia fuerte (ADX) y stop por la volatilidad."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 14 ativos aprovados. Melhores por mês: US500 M30 10,6 op +2,9R, NAS100 M15 12,6 op +2,4R, US30 M1 7,9 op +2,3R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 14 approved assets. Best per month: US500 M30 10.6 op +2.9R, NAS100 M15 12.6 op +2.4R, US30 M1 7.9 op +2.3R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 14 activos aprobados. Mejores por mes: US500 M30 10,6 op +2,9R, NAS100 M15 12,6 op +2,4R, US30 M1 7,9 op +2,3R."
  },
  "stats": {
   "assets": 14,
   "opm": 105.2,
   "best": {
    "sym": "US500",
    "tf": "M30",
    "rpm": 2.9,
    "opm": 10.6
   }
  },
  "perSymbol": {
   "US500": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 7,
     "e5": 25,
     "e6": 0,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 7,
     "e5": 30,
     "e6": 0,
     "lz": 1,
     "lk": 31,
     "ld": 5,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "GBPJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 7,
     "e5": 20,
     "e6": 0,
     "lz": 1,
     "lk": 31,
     "ld": 20,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 5,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 25,
     "e6": 0,
     "lz": 1,
     "lk": 30,
     "ld": 20,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 30,
     "e6": 0,
     "lz": 1,
     "lk": 30,
     "ld": 20,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 25,
     "e6": 0,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   },
   "EURUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 30,
     "e6": 0,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "AUDUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 7,
     "e5": 20,
     "e6": 0,
     "lz": 1,
     "lk": 31,
     "ld": 5,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 5,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "US30": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 2,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "lz": 1,
     "lk": 28,
     "ld": 10,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 7,
     "e5": 25,
     "e6": 0,
     "lz": 1,
     "lk": 31,
     "ld": 5,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 5,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 30,
     "tk": 20,
     "tl": 0
    }
   },
   "XAUUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 2,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 14,
     "e5": 20,
     "e6": 0,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 20,
     "e6": 0,
     "lz": 1,
     "lk": 31,
     "ld": 20,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "lz": 1,
     "lk": 30,
     "ld": 5,
     "sk": 10,
     "tk": 20,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 30,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-zone-breakout",
  "cortex": "zone-breakout",
  "replaces": "zone-breakout",
  "name": {
   "pt": "Rompimento com força",
   "en": "Breakout with strength",
   "es": "Ruptura con fuerza"
  },
  "how": {
   "pt": "RSI rompe 65-75 (compra) ou 35-25 (venda) com ADX a favor e sem topo/fundo grande logo à frente.",
   "en": "RSI breaks 65-75 (buy) or 35-25 (sell) with ADX in favor and no big high/low right ahead.",
   "es": "El RSI rompe 65-75 (compra) o 35-25 (venta) con ADX a favor y sin máximo/mínimo grande justo adelante."
  },
  "weak": {
   "pt": "Rompimento que volta. Tratado com: força mínima e bloqueio perto de zona contrária.",
   "en": "Breakouts that fail. Handled with: minimum strength and a block near opposing zones.",
   "es": "Rupturas que vuelven. Tratado con: fuerza mínima y bloqueo cerca de zona contraria."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 14 ativos aprovados. Melhores por mês: GER40 M30 8,6 op +3,0R, NAS100 M5 6,9 op +2,5R, USDJPY H1 5,3 op +2,4R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 14 approved assets. Best per month: GER40 M30 8.6 op +3.0R, NAS100 M5 6.9 op +2.5R, USDJPY H1 5.3 op +2.4R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 14 activos aprobados. Mejores por mes: GER40 M30 8,6 op +3,0R, NAS100 M5 6,9 op +2,5R, USDJPY H1 5,3 op +2,4R."
  },
  "stats": {
   "assets": 14,
   "opm": 86.9,
   "best": {
    "sym": "GER40",
    "tf": "M30",
    "rpm": 3.0,
    "opm": 8.6
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 35,
     "e6": 1,
     "tm": 1,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 14,
     "e5": 35,
     "e6": 1,
     "tm": 1,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 35,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 30,
     "am": 4,
     "lz": 2,
     "lk": 12,
     "ld": 10,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 25,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 30,
     "am": 4,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 30,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "lz": 2,
     "lk": 14,
     "ld": 5,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 10,
     "tk": 20,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 14,
     "e5": 25,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "US30": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 9,
     "e5": 25,
     "e6": 1,
     "aa": 60,
     "ap": 14,
     "av": 30,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 9,
     "e5": 30,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "lz": 2,
     "lk": 12,
     "ld": 10,
     "tm": 1,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "US500": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 25,
     "e6": 1,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "USDCHF": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 14,
     "e5": 30,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 30,
     "am": 4,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 35,
     "e6": 1,
     "tm": 1,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 35,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "lz": 2,
     "lk": 14,
     "ld": 5,
     "tm": 1,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 35,
     "e6": 1,
     "lz": 2,
     "lk": 14,
     "ld": 5,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "USDCAD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 35,
     "e6": 1,
     "lz": 2,
     "lk": 14,
     "ld": 5,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 30,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-trend-pullback",
  "cortex": "trend-pullback",
  "replaces": "trend-pullback",
  "name": {
   "pt": "Recuo na tendência",
   "en": "Trend pullback",
   "es": "Retroceso en la tendencia"
  },
  "how": {
   "pt": "Em tendência (ADX ou médias), compra o recuo quando o RSI desce na zona e vende o repique quando sobe.",
   "en": "In a trend (ADX or averages), buys the pullback when RSI dips into the zone and sells the bounce when it rises.",
   "es": "En tendencia (ADX o medias), compra el retroceso cuando el RSI baja a la zona y vende el rebote cuando sube."
  },
  "weak": {
   "pt": "O recuo vira reversão. Tratado com: tendência obrigatória e stop pela volatilidade.",
   "en": "The pullback becomes a reversal. Handled with: mandatory trend and a volatility stop.",
   "es": "El retroceso se vuelve reversión. Tratado con: tendencia obligatoria y stop por la volatilidad."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 14 ativos aprovados. Melhores por mês: XAUUSD M5 17,1 op +2,5R, BTCUSD M5 7,3 op +2,2R, GER40 M5 5,7 op +2,2R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 14 approved assets. Best per month: XAUUSD M5 17.1 op +2.5R, BTCUSD M5 7.3 op +2.2R, GER40 M5 5.7 op +2.2R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 14 activos aprobados. Mejores por mes: XAUUSD M5 17,1 op +2,5R, BTCUSD M5 7,3 op +2,2R, GER40 M5 5,7 op +2,2R."
  },
  "stats": {
   "assets": 14,
   "opm": 90.2,
   "best": {
    "sym": "XAUUSD",
    "tf": "M5",
    "rpm": 2.5,
    "opm": 17.1
   }
  },
  "perSymbol": {
   "BTCUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "aa": 60,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 25,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "XAUUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 7,
     "e5": 35,
     "e6": 0,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 3,
     "sk": 30,
     "tk": 20,
     "tl": 0
    }
   },
   "US500": {
    "engine": 20,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 7,
     "e5": 25,
     "e6": 0,
     "tm": 3,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 35,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 25,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "EURJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 25,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "AUDUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "tm": 1,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 25,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 14,
     "e5": 35,
     "e6": 0,
     "tm": 1,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 35,
     "e6": 0,
     "tm": 1,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 25,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "US30": {
    "engine": 20,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "tm": 3,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 25,
     "sk": 10,
     "tk": 20,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 7,
     "e5": 30,
     "e6": 0,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 3,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 20,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 25,
     "e6": 0,
     "tm": 3,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 25,
     "sk": 20,
     "tk": 20,
     "tl": 0
    }
   },
   "GBPJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 25,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 20,
    "trendTf": 240,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 35,
     "e6": 0,
     "tm": 3,
     "sk": 30,
     "tk": 20,
     "tl": 1
    }
   },
   "XTIUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 3,
     "qx": 25,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-mesa-confluence",
  "cortex": "mesa-confluence",
  "replaces": "mesa-confluence",
  "name": {
   "pt": "Mesa de confluência",
   "en": "Confluence desk",
   "es": "Mesa de confluencia"
  },
  "how": {
   "pt": "O RSI avisa e a Mesa confirma: tendência, zona, vela, divergência, MACD, horário e espaço até a zona contrária somam uma nota mínima.",
   "en": "RSI alerts and the Desk confirms: trend, zone, candle, divergence, MACD, session and room to the opposing zone add up to a minimum score.",
   "es": "El RSI avisa y la Mesa confirma: tendencia, zona, vela, divergencia, MACD, horario y espacio hasta la zona contraria suman una nota mínima."
  },
  "weak": {
   "pt": "Opera menos. Tratado com: nota de reversão nova onde a tendência vetava boas entradas.",
   "en": "Trades less. Handled with: a new reversal score where the trend vetoed good entries.",
   "es": "Opera menos. Tratado con: nota de reversión nueva donde la tendencia vetaba buenas entradas."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 13 ativos aprovados. Melhores por mês: XAUUSD M5 15,8 op +5,8R, XTIUSD M5 11,2 op +2,3R, US30 M15 9,0 op +2,3R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 13 approved assets. Best per month: XAUUSD M5 15.8 op +5.8R, XTIUSD M5 11.2 op +2.3R, US30 M15 9.0 op +2.3R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 13 activos aprobados. Mejores por mes: XAUUSD M5 15,8 op +5,8R, XTIUSD M5 11,2 op +2,3R, US30 M15 9,0 op +2,3R."
  },
  "stats": {
   "assets": 13,
   "opm": 85.0,
   "best": {
    "sym": "XAUUSD",
    "tf": "M5",
    "rpm": 5.8,
    "opm": 15.8
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 9,
     "e5": 25,
     "e6": 0,
     "e8": 1,
     "e7": 2003,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "US500": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 9,
     "e5": 30,
     "e6": 0,
     "e8": 1,
     "e7": 1503,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "US30": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 9,
     "e5": 30,
     "e6": 0,
     "e8": 2,
     "e7": 1502,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 25,
     "e6": 0,
     "e8": 2,
     "e7": 2002,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 9,
     "e5": 20,
     "e6": 0,
     "e8": 2,
     "e7": 1503,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 9,
     "e5": 30,
     "e6": 0,
     "e8": 1,
     "e7": 1507,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 5,
     "e5": 30,
     "e6": 0,
     "e8": 1,
     "e7": 1507,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 9,
     "e5": 25,
     "e6": 0,
     "e8": 2,
     "e7": 2004,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "e8": 2,
     "e7": 2003,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 5,
     "e5": 25,
     "e6": 0,
     "e8": 1,
     "e7": 2006,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 9,
     "e5": 30,
     "e6": 0,
     "e8": 2,
     "e7": 1503,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 25,
     "e6": 0,
     "e8": 2,
     "e7": 2002,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 6,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "e8": 1,
     "e7": 1503,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 20,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-swing-h1",
  "cortex": "swing-h1",
  "replaces": "swing-h1",
  "name": {
   "pt": "Swing",
   "en": "Swing",
   "es": "Swing"
  },
  "how": {
   "pt": "RSI na zona de reversão com a tendência maior (D1 ou ADX do H4) a favor e perto de topo/fundo; alvo longo.",
   "en": "RSI in the reversal zone with the higher trend (D1 or H4 ADX) in favor and near a high/low; long target.",
   "es": "RSI en la zona de reversión con la tendencia mayor (D1 o ADX de H4) a favor y cerca de máximo/mínimo; objetivo largo."
  },
  "weak": {
   "pt": "Fica aberta mais tempo. Tratado com: tempo máximo e alvo de até 5R.",
   "en": "Stays open longer. Handled with: a maximum time and a target of up to 5R.",
   "es": "Queda abierta más tiempo. Tratado con: tiempo máximo y objetivo de hasta 5R."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 16 ativos aprovados. Melhores por mês: NAS100 H1 13,1 op +5,0R, US500 H1 10,5 op +3,6R, XAUUSD M30 9,3 op +3,4R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 16 approved assets. Best per month: NAS100 H1 13.1 op +5.0R, US500 H1 10.5 op +3.6R, XAUUSD M30 9.3 op +3.4R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 16 activos aprobados. Mejores por mes: NAS100 H1 13,1 op +5,0R, US500 H1 10,5 op +3,6R, XAUUSD M30 9,3 op +3,4R."
  },
  "stats": {
   "assets": 16,
   "opm": 108.7,
   "best": {
    "sym": "NAS100",
    "tf": "H1",
    "rpm": 5.0,
    "opm": 13.1
   }
  },
  "perSymbol": {
   "NAS100": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 35,
     "e6": 0,
     "lz": 1,
     "lk": 28,
     "ld": 30,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 14,
     "e5": 35,
     "e6": 0,
     "lz": 1,
     "lk": 28,
     "ld": 20,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "tm": 1,
     "lz": 1,
     "lk": 28,
     "ld": 30,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "aa": 60,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "XAUUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 14,
     "e5": 35,
     "e6": 0,
     "tm": 1,
     "lz": 1,
     "lk": 28,
     "ld": 30,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "US30": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "lz": 1,
     "lk": 28,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCAD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 9,
     "e5": 35,
     "e6": 0,
     "aa": 240,
     "ap": 14,
     "av": 25,
     "am": 3,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 9,
     "e5": 30,
     "e6": 0,
     "tm": 1,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 20,
     "tk": 20,
     "tl": 1
    }
   },
   "GBPJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 25,
     "e6": 0,
     "lz": 1,
     "lk": 28,
     "ld": 20,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "AUDUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "tm": 1,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 9,
     "e5": 25,
     "e6": 0,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "NZDUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 35,
     "e6": 0,
     "aa": 240,
     "ap": 14,
     "av": 25,
     "am": 3,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "tm": 1,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 25,
     "e6": 0,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "aa": 240,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 25,
     "e6": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-buy-dips-index",
  "cortex": "buy-dips-index",
  "replaces": "buy-dips-index",
  "name": {
   "pt": "Compra nas quedas",
   "en": "Buy the dips",
   "es": "Compra en las caídas"
  },
  "how": {
   "pt": "Só compra: RSI cai na zona com a tendência do D1 em alta (trava obrigatória).",
   "en": "Buy only: RSI drops into the zone with the D1 trend up (mandatory lock).",
   "es": "Solo compra: el RSI cae a la zona con la tendencia de D1 al alza (traba obligatoria)."
  },
  "weak": {
   "pt": "Mercado virando pra baixo. Tratado com: trava do D1 (aprovada pelo espelho) e BTC fora.",
   "en": "A market turning down. Handled with: the D1 lock (approved by the mirror test) and BTC excluded.",
   "es": "Mercado girando a la baja. Tratado con: traba de D1 (aprobada por la prueba espejo) y BTC fuera."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 5 ativos aprovados. Melhores por mês: US500 M30 6,7 op +2,2R, XAUUSD M30 9,5 op +1,9R, NAS100 H1 8,4 op +1,9R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 5 approved assets. Best per month: US500 M30 6.7 op +2.2R, XAUUSD M30 9.5 op +1.9R, NAS100 H1 8.4 op +1.9R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 5 activos aprobados. Mejores por mes: US500 M30 6,7 op +2,2R, XAUUSD M30 9,5 op +1,9R, NAS100 H1 8,4 op +1,9R."
  },
  "stats": {
   "assets": 5,
   "opm": 35.1,
   "best": {
    "sym": "US500",
    "tf": "M30",
    "rpm": 2.2,
    "opm": 6.7
   }
  },
  "perSymbol": {
   "US500": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 1,
    "recipe": {
     "et": 30,
     "e4": 7,
     "e5": 25,
     "e6": 0,
     "tm": 1,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "XAUUSD": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 1,
    "recipe": {
     "et": 30,
     "e4": 7,
     "e5": 25,
     "e6": 0,
     "tm": 1,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 13,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 1,
    "recipe": {
     "et": 60,
     "e4": 3,
     "e5": 30,
     "e6": 0,
     "tm": 2,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 1,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 30,
     "e6": 0,
     "tm": 1,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 20,
    "trendTf": 1440,
    "pairStartHour": 13,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 1,
    "recipe": {
     "et": 30,
     "e4": 14,
     "e5": 30,
     "e6": 0,
     "tm": 2,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "qa": 1,
     "qt": 15,
     "qn": 2,
     "qx": 25,
     "sk": 10,
     "tk": 20,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-crypto-momentum",
  "cortex": "crypto-momentum",
  "replaces": "crypto-momentum",
  "name": {
   "pt": "Momento cripto",
   "en": "Crypto momentum",
   "es": "Momento cripto"
  },
  "how": {
   "pt": "RSI rompe com força nas criptomoedas, nos dias aprovados de cada uma (BTC de segunda a sexta, ETH todos os dias).",
   "en": "RSI breaks out with strength in cryptocurrencies, on each one's approved days (BTC Mon-Fri, ETH every day).",
   "es": "El RSI rompe con fuerza en las criptomonedas, en los días aprobados de cada una (BTC de lunes a viernes, ETH todos los días)."
  },
  "weak": {
   "pt": "Fim de semana com pouca liquidez. Tratado com: dias por ativo.",
   "en": "Weekends with low liquidity. Handled with: days per asset.",
   "es": "Fin de semana con poca liquidez. Tratado con: días por activo."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 2 ativos aprovados. Melhores por mês: ETHUSD M30 11,8 op +3,2R, BTCUSD M30 11,8 op +2,8R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 2 approved assets. Best per month: ETHUSD M30 11.8 op +3.2R, BTCUSD M30 11.8 op +2.8R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 2 activos aprobados. Mejores por mes: ETHUSD M30 11,8 op +3,2R, BTCUSD M30 11,8 op +2,8R."
  },
  "stats": {
   "assets": 2,
   "opm": 23.6,
   "best": {
    "sym": "ETHUSD",
    "tf": "M30",
    "rpm": 3.2,
    "opm": 11.8
   }
  },
  "perSymbol": {
   "ETHUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 9,
     "e5": 30,
     "e6": 1,
     "aa": 60,
     "ap": 14,
     "av": 30,
     "am": 3,
     "dw": 0,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 20,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e5": 35,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 30,
     "am": 3,
     "lz": 2,
     "lk": 12,
     "ld": 10,
     "dw": 0,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-fimathe",
  "cortex": "fimathe",
  "replaces": "fimathe",
  "name": {
   "pt": "Fimathe",
   "en": "Fimathe",
   "es": "Fimathe"
  },
  "how": {
   "pt": "Canal das últimas 10 velas; entra quando o preço fecha 25% além do canal com a média do H1 apontando a favor e a tendência do D1 junto.",
   "en": "Channel of the last 10 candles; enters when price closes 25% beyond the channel with the H1 average pointing in favor and the D1 trend aligned.",
   "es": "Canal de las últimas 10 velas; entra cuando el precio cierra 25% más allá del canal con la media de H1 a favor y la tendencia de D1 alineada."
  },
  "weak": {
   "pt": "Canal estreito dá sinal falso. Tratado com: trava do D1 e tempos M30/H1.",
   "en": "Narrow channels give false signals. Handled with: the D1 lock and M30/H1 timeframes.",
   "es": "Canales estrechos dan señales falsas. Tratado con: traba de D1 y temporalidades M30/H1."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 15 ativos aprovados. Melhores por mês: XAUUSD M30 11,0 op +4,7R, BTCUSD M15 6,7 op +2,6R, US30 H1 6,3 op +2,1R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 15 approved assets. Best per month: XAUUSD M30 11.0 op +4.7R, BTCUSD M15 6.7 op +2.6R, US30 H1 6.3 op +2.1R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 15 activos aprobados. Mejores por mes: XAUUSD M30 11,0 op +4,7R, BTCUSD M15 6,7 op +2,6R, US30 H1 6,3 op +2,1R."
  },
  "stats": {
   "assets": 15,
   "opm": 79.3,
   "best": {
    "sym": "XAUUSD",
    "tf": "M30",
    "rpm": 4.7,
    "opm": 11.0
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 3,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "XAGUSD": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 20,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "AUDUSD": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 37,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 25,
     "tm": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-open-london",
  "cortex": "open-london",
  "replaces": "open-london",
  "name": {
   "pt": "Abertura de Londres",
   "en": "London open",
   "es": "Apertura de Londres"
  },
  "how": {
   "pt": "Faixa dos primeiros minutos de Londres (07h UTC); entra no 1º rompimento do dia, com faixa estreita e tendência a favor onde aprovado.",
   "en": "Range of London's first minutes (07h UTC); enters the day's 1st breakout, with a narrow range and trend in favor where approved.",
   "es": "Rango de los primeros minutos de Londres (07h UTC); entra en la 1ª ruptura del día, con rango estrecho y tendencia a favor donde se aprobó."
  },
  "weak": {
   "pt": "Dias sem direção. Tratado com: só o 1º rompimento e faixa estreita.",
   "en": "Directionless days. Handled with: only the 1st breakout and a narrow range.",
   "es": "Días sin dirección. Tratado con: solo la 1ª ruptura y rango estrecho."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 12 ativos aprovados. Melhores por mês: GER40 M30 5,3 op +2,9R, EURUSD M5 9,7 op +2,8R, XAUUSD M30 12,6 op +2,7R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 12 approved assets. Best per month: GER40 M30 5.3 op +2.9R, EURUSD M5 9.7 op +2.8R, XAUUSD M30 12.6 op +2.7R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 12 activos aprobados. Mejores por mes: GER40 M30 5,3 op +2,9R, EURUSD M5 9,7 op +2,8R, XAUUSD M30 12,6 op +2,7R."
  },
  "stats": {
   "assets": 12,
   "opm": 86.5,
   "best": {
    "sym": "GER40",
    "tf": "M30",
    "rpm": 2.9,
    "opm": 5.3
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 420,
     "e5": 30,
     "e8": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 0,
     "e6": 1,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 420,
     "e5": 15,
     "e8": 0,
     "tm": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 50,
     "e6": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 420,
     "e5": 60,
     "e8": 0,
     "tm": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "e7": 0,
     "e6": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 420,
     "e5": 15,
     "e8": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "e7": 25,
     "e6": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 420,
     "e5": 15,
     "e8": 0,
     "tm": 2,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 50,
     "e6": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 420,
     "e5": 60,
     "e8": 0,
     "tm": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 0,
     "e6": 1,
     "sk": 30,
     "tk": 20,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 420,
     "e5": 30,
     "e8": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 25,
     "e6": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 420,
     "e5": 30,
     "e8": 0,
     "tm": 1,
     "e7": 50,
     "e6": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "XTIUSD": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 420,
     "e5": 60,
     "e8": 0,
     "e7": 25,
     "e6": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 420,
     "e5": 30,
     "e8": 0,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "e7": 0,
     "e6": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 420,
     "e5": 15,
     "e8": 0,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 0,
     "e6": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "US500": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 420,
     "e5": 15,
     "e8": 0,
     "tm": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 50,
     "e6": 1,
     "sk": 30,
     "tk": 20,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-open-newyork",
  "cortex": "open-newyork",
  "replaces": "open-newyork",
  "name": {
   "pt": "Abertura de Nova York",
   "en": "New York open",
   "es": "Apertura de Nueva York"
  },
  "how": {
   "pt": "Faixa das 09h30 (ou 08h20) de Nova York, com horário de verão; entra no rompimento por fechamento.",
   "en": "Range at 09:30 (or 08:20) New York time, DST-aware; enters the breakout on a close.",
   "es": "Rango de las 09:30 (o 08:20) de Nueva York, con horario de verano; entra en la ruptura por cierre."
  },
  "weak": {
   "pt": "Rompimento que volta. Tratado com: faixa estreita, NR4 e saída em 6h30.",
   "en": "Breakouts that fail. Handled with: a narrow range, NR4 and exit within 6h30.",
   "es": "Rupturas que vuelven. Tratado con: rango estrecho, NR4 y salida en 6h30."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 12 ativos aprovados. Melhores por mês: US500 M15 11,8 op +2,1R, BTCUSD M1 3,5 op +1,9R, NAS100 M5 6,9 op +1,6R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 12 approved assets. Best per month: US500 M15 11.8 op +2.1R, BTCUSD M1 3.5 op +1.9R, NAS100 M5 6.9 op +1.6R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 12 activos aprobados. Mejores por mes: US500 M15 11,8 op +2,1R, BTCUSD M1 3,5 op +1,9R, NAS100 M5 6,9 op +1,6R."
  },
  "stats": {
   "assets": 12,
   "opm": 67.1,
   "best": {
    "sym": "US500",
    "tf": "M15",
    "rpm": 2.1,
    "opm": 11.8
   }
  },
  "perSymbol": {
   "GER40": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "tm": 1,
     "e6": 1,
     "e7": 25,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 570,
     "e5": 15,
     "e8": 1,
     "tm": 1,
     "e6": 1,
     "e7": 0,
     "sk": 20,
     "tk": 20,
     "tl": 0
    }
   },
   "US500": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 570,
     "e5": 30,
     "e8": 1,
     "e6": 1,
     "e7": 50,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "XAUUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 500,
     "e5": 15,
     "e8": 1,
     "tm": 3,
     "e6": 1,
     "e7": 25,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "GBPUSD": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 500,
     "e5": 15,
     "e8": 1,
     "e6": 3,
     "e7": 50,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "US30": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 570,
     "e5": 30,
     "e8": 1,
     "e6": 3,
     "e7": 0,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "XAGUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "tm": 3,
     "e6": 1,
     "e7": 50,
     "sk": 10,
     "tk": 20,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "e6": 3,
     "e7": 0,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 570,
     "e5": 30,
     "e8": 1,
     "tm": 3,
     "e6": 1,
     "e7": 50,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 500,
     "e5": 15,
     "e8": 1,
     "tm": 3,
     "e6": 1,
     "e7": 50,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "tm": 3,
     "e6": 1,
     "e7": 0,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "e6": 3,
     "e7": 0,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-cycles-squeeze",
  "cortex": "cycles-squeeze",
  "replaces": "cycles-squeeze",
  "name": {
   "pt": "Ciclos: compressão e expansão",
   "en": "Cycles: compression and expansion",
   "es": "Ciclos: compresión y expansión"
  },
  "how": {
   "pt": "Várias velas de volatilidade baixa e o fechamento fora da caixa delas, a favor da tendência.",
   "en": "Several low-volatility candles and a close outside their box, with the trend.",
   "es": "Varias velas de baja volatilidad y el cierre fuera de su caja, a favor de la tendencia."
  },
  "weak": {
   "pt": "Rompimento sem força. Tratado com: vela forte e 1º rompimento.",
   "en": "Breakouts without strength. Handled with: a strong candle and the 1st breakout.",
   "es": "Rupturas sin fuerza. Tratado con: vela fuerte y 1ª ruptura."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 14 ativos aprovados. Melhores por mês: US30 M30 8,8 op +4,7R, BTCUSD M1 4,6 op +2,6R, NAS100 M15 8,3 op +2,5R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 14 approved assets. Best per month: US30 M30 8.8 op +4.7R, BTCUSD M1 4.6 op +2.6R, NAS100 M15 8.3 op +2.5R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 14 activos aprobados. Mejores por mes: US30 M30 8,8 op +4,7R, BTCUSD M1 4,6 op +2,6R, NAS100 M15 8,3 op +2,5R."
  },
  "stats": {
   "assets": 14,
   "opm": 80.7,
   "best": {
    "sym": "US30",
    "tf": "M30",
    "rpm": 4.7,
    "opm": 8.8
   }
  },
  "perSymbol": {
   "BTCUSD": {
    "engine": 31,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 8,
     "e5": 6,
     "e6": 0,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 31,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 8,
     "e6": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 31,
    "trendTf": 60,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 5,
     "e5": 8,
     "e6": 0,
     "tm": 1,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "US30": {
    "engine": 31,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 8,
     "e5": 7,
     "e6": 1,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 31,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 7,
     "e6": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "XAUUSD": {
    "engine": 31,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 5,
     "e5": 7,
     "e6": 2,
     "tm": 1,
     "sk": 30,
     "tk": 20,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 31,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e5": 8,
     "e6": 1,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 31,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 8,
     "e5": 8,
     "e6": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 31,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 8,
     "e6": 1,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCHF": {
    "engine": 31,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 8,
     "e6": 2,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 31,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e5": 6,
     "e6": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 31,
    "trendTf": 60,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 8,
     "e6": 2,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "GBPJPY": {
    "engine": 31,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 5,
     "e5": 8,
     "e6": 1,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 31,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 12,
     "e5": 8,
     "e6": 2,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-turtle",
  "cortex": "turtle",
  "replaces": "turtle",
  "name": {
   "pt": "Tartaruga",
   "en": "Turtle",
   "es": "Tortuga"
  },
  "how": {
   "pt": "Rompimento da máxima/mínima das últimas 10, 20 ou 55 velas, a favor da tendência.",
   "en": "Breakout of the high/low of the last 10, 20 or 55 candles, with the trend.",
   "es": "Ruptura del máximo/mínimo de las últimas 10, 20 o 55 velas, a favor de la tendencia."
  },
  "weak": {
   "pt": "Muitos rompimentos falsos. Tratado com: tendência e ADX, alvo com stop móvel.",
   "en": "Many false breakouts. Handled with: trend and ADX, target with trailing stop.",
   "es": "Muchas rupturas falsas. Tratado con: tendencia y ADX, objetivo con stop móvil."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 9 ativos aprovados. Melhores por mês: XAUUSD M30 15,2 op +2,7R, GER40 H1 6,5 op +2,5R, XAGUSD M5 7,5 op +1,2R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 9 approved assets. Best per month: XAUUSD M30 15.2 op +2.7R, GER40 H1 6.5 op +2.5R, XAGUSD M5 7.5 op +1.2R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 9 activos aprobados. Mejores por mes: XAUUSD M30 15,2 op +2,7R, GER40 H1 6,5 op +2,5R, XAGUSD M5 7,5 op +1,2R."
  },
  "stats": {
   "assets": 9,
   "opm": 75.7,
   "best": {
    "sym": "XAUUSD",
    "tf": "M30",
    "rpm": 2.7,
    "opm": 15.2
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 20,
     "tm": 3,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 55,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "US30": {
    "engine": 38,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "tm": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 20,
     "tl": 1
    }
   },
   "GBPUSD": {
    "engine": 38,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "tm": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 55,
     "tm": 3,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "XAGUSD": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 10,
     "tm": 3,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "US500": {
    "engine": 38,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 20,
     "tk": 20,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 38,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 20,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 38,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 55,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-ma-cross",
  "cortex": "ma-cross",
  "replaces": "ma-cross",
  "name": {
   "pt": "Cruzamento de médias",
   "en": "Moving average cross",
   "es": "Cruce de medias"
  },
  "how": {
   "pt": "Médias 12/26 ou 20/50 cruzam a favor da tendência do D1/H4; alvo longo.",
   "en": "12/26 or 20/50 averages cross with the D1/H4 trend; long target.",
   "es": "Medias 12/26 o 20/50 se cruzan a favor de la tendencia de D1/H4; objetivo largo."
  },
  "weak": {
   "pt": "Cruzamento atrasado em lateral. Tratado com: tendência maior e força.",
   "en": "Late crosses in ranges. Handled with: higher trend and strength.",
   "es": "Cruces tardíos en lateral. Tratado con: tendencia mayor y fuerza."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 15 ativos aprovados. Melhores por mês: XAUUSD M15 6,2 op +2,6R, USDCHF M30 4,2 op +2,3R, US500 M15 5,5 op +1,9R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 15 approved assets. Best per month: XAUUSD M15 6.2 op +2.6R, USDCHF M30 4.2 op +2.3R, US500 M15 5.5 op +1.9R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 15 activos aprobados. Mejores por mes: XAUUSD M15 6,2 op +2,6R, USDCHF M30 4,2 op +2,3R, US500 M15 5,5 op +1,9R."
  },
  "stats": {
   "assets": 15,
   "opm": 73.3,
   "best": {
    "sym": "XAUUSD",
    "tf": "M15",
    "rpm": 2.6,
    "opm": 6.2
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 33,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 20,
     "e5": 50,
     "e6": 1,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 33,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 20,
     "e5": 50,
     "e6": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 33,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 20,
     "e5": 50,
     "e6": 1,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 3,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 33,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 20,
     "e5": 50,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 0,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 33,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 12,
     "e5": 26,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 33,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 12,
     "e5": 26,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 0,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "XTIUSD": {
    "engine": 33,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 20,
     "e5": 50,
     "e6": 0,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "USDCHF": {
    "engine": 33,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 12,
     "e5": 26,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 33,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 12,
     "e5": 26,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "tm": 1,
     "sk": 20,
     "tk": 20,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 33,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 12,
     "e5": 26,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 33,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 20,
     "e5": 50,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 0,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 33,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 12,
     "e5": 26,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "XAGUSD": {
    "engine": 33,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 12,
     "e5": 26,
     "e6": 1,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 0,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 33,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 12,
     "e5": 26,
     "e6": 0,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 3,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "GBPUSD": {
    "engine": 33,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 12,
     "e5": 26,
     "e6": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 0,
     "tm": 1,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-bollinger",
  "cortex": "bollinger",
  "replaces": "bollinger",
  "name": {
   "pt": "Bollinger volta pra média",
   "en": "Bollinger mean reversion",
   "es": "Bollinger vuelta a la media"
  },
  "how": {
   "pt": "Fecha fora da banda (desvio 2,5 ou 3) e a vela seguinte volta pra dentro.",
   "en": "Closes outside the band (2.5 or 3 deviation) and the next candle comes back inside.",
   "es": "Cierra fuera de la banda (desviación 2,5 o 3) y la vela siguiente vuelve adentro."
  },
  "weak": {
   "pt": "Tendência forte não volta. Tratado com: trava de ADX/D1 e RSI confirmando.",
   "en": "Strong trends don't revert. Handled with: ADX/D1 lock and RSI confirmation.",
   "es": "La tendencia fuerte no vuelve. Tratado con: traba de ADX/D1 y RSI confirmando."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 14 ativos aprovados. Melhores por mês: US30 M5 8,5 op +3,4R, NAS100 M1 10,8 op +2,6R, GBPJPY M15 11,5 op +2,6R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 14 approved assets. Best per month: US30 M5 8.5 op +3.4R, NAS100 M1 10.8 op +2.6R, GBPJPY M15 11.5 op +2.6R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 14 activos aprobados. Mejores por mes: US30 M5 8,5 op +3,4R, NAS100 M1 10,8 op +2,6R, GBPJPY M15 11,5 op +2,6R."
  },
  "stats": {
   "assets": 14,
   "opm": 90.6,
   "best": {
    "sym": "US30",
    "tf": "M5",
    "rpm": 3.4,
    "opm": 8.5
   }
  },
  "perSymbol": {
   "US500": {
    "engine": 34,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 30,
     "e5": 25,
     "e6": 1,
     "tm": 1,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 30,
     "e5": 30,
     "e6": 1,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "XAUUSD": {
    "engine": 34,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 30,
     "e5": 25,
     "e6": 1,
     "qa": 1,
     "qt": 15,
     "qn": 0,
     "qx": 13,
     "tm": 1,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 20,
     "e5": 30,
     "e6": 1,
     "qa": 1,
     "qt": 15,
     "qn": 0,
     "qx": 13,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 30,
     "e5": 25,
     "e6": 1,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 13,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "lz": 1,
     "lk": 30,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPJPY": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 30,
     "e5": 30,
     "e6": 0,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 30,
     "e5": 25,
     "e6": 0,
     "qa": 1,
     "qt": 15,
     "qn": 0,
     "qx": 13,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 30,
     "e5": 30,
     "e6": 0,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 30,
     "e5": 25,
     "e6": 1,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 20,
     "e5": 25,
     "e6": 0,
     "qa": 1,
     "qt": 15,
     "qn": 0,
     "qx": 10,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 5,
     "lz": 1,
     "lk": 31,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 30,
     "e5": 30,
     "e6": 1,
     "aa": 60,
     "ap": 14,
     "av": 20,
     "am": 7,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "AUDUSD": {
    "engine": 34,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 20,
     "e5": 25,
     "e6": 0,
     "qa": 1,
     "qt": 15,
     "qn": 0,
     "qx": 13,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 34,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 7,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 20,
     "e5": 25,
     "e6": 0,
     "qa": 1,
     "qt": 15,
     "qn": 5,
     "qx": 13,
     "aa": 60,
     "ap": 14,
     "av": 20,
     "am": 7,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 34,
    "trendTf": 1440,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 30,
     "e5": 30,
     "e6": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-liquidity-sweep",
  "cortex": "liquidity-sweep",
  "replaces": "liquidity-sweep",
  "name": {
   "pt": "Varredura de liquidez",
   "en": "Liquidity sweep",
   "es": "Barrido de liquidez"
  },
  "how": {
   "pt": "A vela fura a máxima/mínima de ontem e fecha de volta: entra contra a varredura (1ª do dia).",
   "en": "The candle pierces yesterday's high/low and closes back: enters against the sweep (1st of the day).",
   "es": "La vela perfora el máximo/mínimo de ayer y cierra de vuelta: entra contra el barrido (1º del día)."
  },
  "weak": {
   "pt": "Rompimento verdadeiro. Tratado com: 1ª do dia e vela de rejeição.",
   "en": "True breakouts. Handled with: 1st of the day and a rejection candle.",
   "es": "Rupturas verdaderas. Tratado con: 1º del día y vela de rechazo."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 10 ativos aprovados. Melhores por mês: US30 H1 8,7 op +2,7R, BTCUSD H1 4,1 op +1,8R, US500 M1 3,6 op +1,3R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 10 approved assets. Best per month: US30 H1 8.7 op +2.7R, BTCUSD H1 4.1 op +1.8R, US500 M1 3.6 op +1.3R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 10 activos aprobados. Mejores por mes: US30 H1 8,7 op +2,7R, BTCUSD H1 4,1 op +1,8R, US500 M1 3,6 op +1,3R."
  },
  "stats": {
   "assets": 10,
   "opm": 48.3,
   "best": {
    "sym": "US30",
    "tf": "H1",
    "rpm": 2.7,
    "opm": 8.7
   }
  },
  "perSymbol": {
   "US30": {
    "engine": 35,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 0,
     "e6": 1,
     "e5": 0,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 35,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 0,
     "e6": 1,
     "e5": 58,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "US500": {
    "engine": 35,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 0,
     "e6": 1,
     "e5": 0,
     "tm": 11,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 35,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 1,
     "e6": 1,
     "e5": 0,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "XAUUSD": {
    "engine": 35,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 1,
     "e6": 1,
     "e5": 0,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 35,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 1,
     "e6": 1,
     "e5": 0,
     "tm": 11,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 35,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 1,
     "e6": 1,
     "e5": 0,
     "sk": 30,
     "tk": 10,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 35,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 0,
     "e6": 1,
     "e5": 0,
     "tm": 11,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 35,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 0,
     "e6": 1,
     "e5": 58,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 35,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 1,
     "e6": 1,
     "e5": 0,
     "tm": 11,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-sinais-tartaruga",
  "cortex": "sinais-tartaruga",
  "replaces": null,
  "name": {
   "pt": "Tartaruga (regras da sala)",
   "en": "Turtle (room rules)",
   "es": "Tortuga (reglas de la sala)"
  },
  "how": {
   "pt": "Tartaruga com as travas da Sala de Sinais: tendência do H1, das 7h às 20h UTC.",
   "en": "Turtle with the Signal Room locks: H1 trend, 7-20h UTC.",
   "es": "Tortuga con las trabas de la Sala de Señales: tendencia de H1, de 7 a 20h UTC."
  },
  "weak": {
   "pt": "Opera menos. Tratado com: só horário líquido.",
   "en": "Trades less. Handled with: liquid hours only.",
   "es": "Opera menos. Tratado con: solo horario líquido."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 6 ativos aprovados. Melhores por mês: XAUUSD M15 13,1 op +2,5R, GER40 M15 15,4 op +2,1R, GBPUSD H1 11,2 op +0,9R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 6 approved assets. Best per month: XAUUSD M15 13.1 op +2.5R, GER40 M15 15.4 op +2.1R, GBPUSD H1 11.2 op +0.9R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 6 activos aprobados. Mejores por mes: XAUUSD M15 13,1 op +2,5R, GER40 M15 15,4 op +2,1R, GBPUSD H1 11,2 op +0,9R."
  },
  "stats": {
   "assets": 6,
   "opm": 64.4,
   "best": {
    "sym": "XAUUSD",
    "tf": "M15",
    "rpm": 2.5,
    "opm": 13.1
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 55,
     "tm": 3,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 10,
     "tm": 3,
     "aa": 5,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 20,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 55,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 20,
     "tk": 20,
     "tl": 1
    }
   },
   "XAGUSD": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 55,
     "tm": 3,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 1,
     "qn": 6,
     "qx": 25,
     "sk": 30,
     "tk": 20,
     "tl": 1
    }
   },
   "US500": {
    "engine": 38,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   }
  },
  "room": true
 },
 {
  "id": "v8-sinais-impulso",
  "cortex": "sinais-impulso",
  "replaces": null,
  "name": {
   "pt": "Impulso (regras da sala)",
   "en": "Impulse (room rules)",
   "es": "Impulso (reglas de la sala)"
  },
  "how": {
   "pt": "Impulso com as travas da Sala de Sinais: H1 50/200, ADX subindo e volatilidade normal.",
   "en": "Impulse with the Signal Room locks: H1 50/200, rising ADX and normal volatility.",
   "es": "Impulso con las trabas de la Sala de Señales: H1 50/200, ADX subiendo y volatilidad normal."
  },
  "weak": {
   "pt": "Opera menos. Tratado com: só as melhores condições.",
   "en": "Trades less. Handled with: only the best conditions.",
   "es": "Opera menos. Tratado con: solo las mejores condiciones."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 9 ativos aprovados. Melhores por mês: XAUUSD M30 7,6 op +3,0R, GER40 H1 4,9 op +1,8R, USDJPY H1 3,3 op +1,8R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 9 approved assets. Best per month: XAUUSD M30 7.6 op +3.0R, GER40 H1 4.9 op +1.8R, USDJPY H1 3.3 op +1.8R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 9 activos aprobados. Mejores por mes: XAUUSD M30 7,6 op +3,0R, GER40 H1 4,9 op +1,8R, USDJPY H1 3,3 op +1,8R."
  },
  "stats": {
   "assets": 9,
   "opm": 61.5,
   "best": {
    "sym": "XAUUSD",
    "tf": "M30",
    "rpm": 3.0,
    "opm": 7.6
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 7,
     "e5": 6,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 12,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 7,
     "e5": 6,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 12,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   },
   "US500": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 10,
     "e5": 12,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 2,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 6,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 2,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 15,
     "e5": 6,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 2,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "XAGUSD": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 7,
     "e5": 12,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 10,
     "tk": 20,
     "tl": 1
    }
   },
   "NZDUSD": {
    "engine": 30,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 10,
     "e5": 12,
     "aa": 15,
     "ap": 14,
     "av": 25,
     "am": 2,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "tm": 3,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": true
 },
 {
  "id": "v8-sinais-varredura",
  "cortex": "sinais-varredura",
  "replaces": null,
  "name": {
   "pt": "Varredura (regras da sala)",
   "en": "Sweep (room rules)",
   "es": "Barrido (reglas de la sala)"
  },
  "how": {
   "pt": "Varredura com as travas da Sala de Sinais: RSI do M15, volatilidade normal, 7h às 20h UTC.",
   "en": "Sweep with the Signal Room locks: M15 RSI, normal volatility, 7-20h UTC.",
   "es": "Barrido con las trabas de la Sala de Señales: RSI de M15, volatilidad normal, 7 a 20h UTC."
  },
  "weak": {
   "pt": "Opera menos. Tratado com: só as melhores condições.",
   "en": "Trades less. Handled with: only the best conditions.",
   "es": "Opera menos. Tratado con: solo las mejores condiciones."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 4 ativos aprovados. Melhores por mês: US30 M15 4,8 op +1,3R, US500 M30 3,3 op +1,0R, EURJPY M15 2,9 op +0,6R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 4 approved assets. Best per month: US30 M15 4.8 op +1.3R, US500 M30 3.3 op +1.0R, EURJPY M15 2.9 op +0.6R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 4 activos aprobados. Mejores por mes: US30 M15 4,8 op +1,3R, US500 M30 3,3 op +1,0R, EURJPY M15 2,9 op +0,6R."
  },
  "stats": {
   "assets": 4,
   "opm": 17.2,
   "best": {
    "sym": "US30",
    "tf": "M15",
    "rpm": 1.3,
    "opm": 4.8
   }
  },
  "perSymbol": {
   "US30": {
    "engine": 35,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 0,
     "e6": 1,
     "e5": 58,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 20,
     "tl": 1
    }
   },
   "EURJPY": {
    "engine": 35,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 0,
     "e6": 1,
     "e5": 58,
     "tm": 11,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "US500": {
    "engine": 35,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 0,
     "e6": 1,
     "e5": 58,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "EURUSD": {
    "engine": 35,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 0,
     "e6": 1,
     "e5": 58,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": true
 },
 {
  "id": "v8-sinais-abertura",
  "cortex": "sinais-abertura",
  "replaces": null,
  "name": {
   "pt": "Abertura das bolsas (regras da sala)",
   "en": "Market open (room rules)",
   "es": "Apertura de bolsas (reglas de la sala)"
  },
  "how": {
   "pt": "Mesmo rompimento de abertura com as travas da Sala de Sinais: tendência do H1, força e volatilidade normal.",
   "en": "The same opening breakout with the Signal Room locks: H1 trend, strength and normal volatility.",
   "es": "La misma ruptura de apertura con las trabas de la Sala de Señales: tendencia de H1, fuerza y volatilidad normal."
  },
  "weak": {
   "pt": "Opera menos. Tratado com: só as melhores condições.",
   "en": "Trades less. Handled with: only the best conditions.",
   "es": "Opera menos. Tratado con: solo las mejores condiciones."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 12 ativos aprovados. Melhores por mês: XAUUSD M15 6,5 op +2,7R, GBPUSD M15 4,9 op +2,2R, NAS100 M15 4,4 op +1,9R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 12 approved assets. Best per month: XAUUSD M15 6.5 op +2.7R, GBPUSD M15 4.9 op +2.2R, NAS100 M15 4.4 op +1.9R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 12 activos aprobados. Mejores por mes: XAUUSD M15 6,5 op +2,7R, GBPUSD M15 4,9 op +2,2R, NAS100 M15 4,4 op +1,9R."
  },
  "stats": {
   "assets": 12,
   "opm": 58.1,
   "best": {
    "sym": "XAUUSD",
    "tf": "M15",
    "rpm": 2.7,
    "opm": 6.5
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 420,
     "e5": 15,
     "e8": 0,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 50,
     "e6": 0,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 420,
     "e5": 30,
     "e8": 0,
     "tm": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 25,
     "e6": 0,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 780,
     "e5": 30,
     "e8": 0,
     "tm": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 25,
     "e6": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "GBPUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 420,
     "e5": 30,
     "e8": 0,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 25,
     "e6": 0,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 420,
     "e5": 30,
     "e8": 0,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 25,
     "e6": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 420,
     "e5": 60,
     "e8": 0,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 50,
     "e6": 0,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 780,
     "e5": 60,
     "e8": 0,
     "tm": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 50,
     "e6": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 780,
     "e5": 30,
     "e8": 0,
     "tm": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 50,
     "e6": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "XAGUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 780,
     "e5": 60,
     "e8": 0,
     "tm": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 50,
     "e6": 0,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 420,
     "e5": 60,
     "e8": 0,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 0,
     "e6": 0,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 420,
     "e5": 15,
     "e8": 0,
     "tm": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 25,
     "e6": 0,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 420,
     "e5": 30,
     "e8": 0,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 0,
     "e6": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": true
 },
 {
  "id": "v8-sinais-fimathe",
  "cortex": "sinais-fimathe",
  "replaces": null,
  "name": {
   "pt": "Fimathe (regras da sala)",
   "en": "Fimathe (room rules)",
   "es": "Fimathe (reglas de la sala)"
  },
  "how": {
   "pt": "Fimathe com as travas da Sala de Sinais: H1 50/200, volatilidade normal, 7h às 20h UTC.",
   "en": "Fimathe with the Signal Room locks: H1 50/200, normal volatility, 7-20h UTC.",
   "es": "Fimathe con las trabas de la Sala de Señales: H1 50/200, volatilidad normal, 7 a 20h UTC."
  },
  "weak": {
   "pt": "Opera menos. Tratado com: só as melhores condições.",
   "en": "Trades less. Handled with: only the best conditions.",
   "es": "Opera menos. Tratado con: solo las mejores condiciones."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 8 ativos aprovados. Melhores por mês: XAUUSD H1 4,4 op +2,5R, US30 M5 5,1 op +1,8R, GER40 H1 4,2 op +1,4R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 8 approved assets. Best per month: XAUUSD H1 4.4 op +2.5R, US30 M5 5.1 op +1.8R, GER40 H1 4.2 op +1.4R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 8 activos aprobados. Mejores por mes: XAUUSD H1 4,4 op +2,5R, US30 M5 5,1 op +1,8R, GER40 H1 4,2 op +1,4R."
  },
  "stats": {
   "assets": 8,
   "opm": 36.0,
   "best": {
    "sym": "XAUUSD",
    "tf": "H1",
    "rpm": 2.5,
    "opm": 4.4
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 37,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 50,
     "tm": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 37,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 40,
     "e5": 25,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 37,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 25,
     "tm": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 37,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 10,
     "e5": 50,
     "tm": 3,
     "aa": 60,
     "ap": 14,
     "av": 25,
     "am": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "US500": {
    "engine": 37,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 50,
     "tm": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 10,
     "tk": 20,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 37,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 10,
     "e5": 100,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCAD": {
    "engine": 37,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 50,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 37,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 10,
     "e5": 50,
     "tm": 3,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 3,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": true
 },
 {
  "id": "v8-smart-money-ict",
  "cortex": "smart-money-ict-varredura-de-liquidez-mss-fvg-order-block-mo",
  "replaces": null,
  "name": {
   "pt": "Smart Money: varredura + quebra",
   "en": "Smart Money: sweep + structure shift",
   "es": "Smart Money: barrido + quiebre"
  },
  "how": {
   "pt": "Varre a liquidez (mínima/máxima de ontem ou da caixa da Ásia), fecha de volta, quebra a estrutura com uma vela de deslocamento e deixa um vazio: entra a mercado.",
   "en": "Sweeps liquidity (yesterday's or the Asian box low/high), closes back, breaks structure with a displacement candle and leaves a gap: enters at market.",
   "es": "Barre la liquidez (mínimo/máximo de ayer o de la caja de Asia), cierra de vuelta, quiebra la estructura con una vela de desplazamiento y deja un vacío: entra a mercado."
  },
  "weak": {
   "pt": "Raro e fraco fora do US30. Tratado com: só os ativos aprovados e uma entrada por lado por dia.",
   "en": "Rare and weak outside US30. Handled with: only the approved assets and one entry per side per day.",
   "es": "Raro y débil fuera del US30. Tratado con: solo los activos aprobados y una entrada por lado por día."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 6 ativos aprovados. Melhores por mês: US30 M30 4,4 op +2,3R, EURJPY M30 4,3 op +1,4R, NAS100 M5 2,8 op +1,2R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 6 approved assets. Best per month: US30 M30 4.4 op +2.3R, EURJPY M30 4.3 op +1.4R, NAS100 M5 2.8 op +1.2R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 6 activos aprobados. Mejores por mes: US30 M30 4,4 op +2,3R, EURJPY M30 4,3 op +1,4R, NAS100 M5 2,8 op +1,2R."
  },
  "stats": {
   "assets": 6,
   "opm": 23.0,
   "best": {
    "sym": "US30",
    "tf": "M30",
    "rpm": 2.3,
    "opm": 4.4
   }
  },
  "perSymbol": {
   "US30": {
    "engine": 29,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 1,
     "e6": 0,
     "e7": 0,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 29,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 0,
     "e6": 0,
     "e7": 0,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 29,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 1,
     "e6": 1,
     "e7": 0,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 29,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 1,
     "e6": 0,
     "e7": 3,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 29,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 0,
     "e6": 0,
     "e7": 0,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 29,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 16,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 1,
     "e6": 1,
     "e7": 0,
     "sk": 20,
     "tk": 20,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-london-breakout",
  "cortex": "london-breakout-rompimento-da-faixa-asiatica",
  "replaces": null,
  "name": {
   "pt": "London Breakout",
   "en": "London Breakout",
   "es": "London Breakout"
  },
  "how": {
   "pt": "Caixa da Ásia (00h-07h UTC); entra quando uma vela fecha fora dela depois da abertura de Londres.",
   "en": "Asian box (00-07h UTC); enters when a candle closes outside it after the London open.",
   "es": "Caja de Asia (00-07h UTC); entra cuando una vela cierra fuera de ella después de la apertura de Londres."
  },
  "weak": {
   "pt": "Caixa larga. Tratado com: largura máxima pela volatilidade do dia.",
   "en": "Wide boxes. Handled with: a maximum width by the day's volatility.",
   "es": "Cajas anchas. Tratado con: ancho máximo por la volatilidad del día."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 9 ativos aprovados. Melhores por mês: XAUUSD M15 9,4 op +2,9R, BTCUSD M1 4,0 op +2,9R, USDJPY M15 13,9 op +2,5R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 9 approved assets. Best per month: XAUUSD M15 9.4 op +2.9R, BTCUSD M1 4.0 op +2.9R, USDJPY M15 13.9 op +2.5R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 9 activos aprobados. Mejores por mes: XAUUSD M15 9,4 op +2,9R, BTCUSD M1 4,0 op +2,9R, USDJPY M15 13,9 op +2,5R."
  },
  "stats": {
   "assets": 9,
   "opm": 62.5,
   "best": {
    "sym": "XAUUSD",
    "tf": "M15",
    "rpm": 2.9,
    "opm": 9.4
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 0,
     "e5": 420,
     "e8": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 0,
     "e6": 0,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 0,
     "e5": 420,
     "e8": 0,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 0,
     "e6": 0,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 0,
     "e5": 420,
     "e8": 0,
     "tm": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 0,
     "e6": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 0,
     "e5": 420,
     "e8": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "e7": 50,
     "e6": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 0,
     "e5": 420,
     "e8": 0,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "e7": 25,
     "e6": 0,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 0,
     "e5": 420,
     "e8": 0,
     "tm": 1,
     "e7": 0,
     "e6": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 0,
     "e5": 420,
     "e8": 0,
     "tm": 1,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "e7": 50,
     "e6": 0,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 0,
     "e5": 420,
     "e8": 0,
     "e7": 25,
     "e6": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 0,
     "e5": 420,
     "e8": 0,
     "tm": 2,
     "aa": 15,
     "ap": 14,
     "av": 20,
     "am": 1,
     "qa": 3,
     "qt": 15,
     "qn": 6,
     "qx": 25,
     "e7": 0,
     "e6": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-asian-range",
  "cortex": "asian-range-faixa-de-toquio-fade-das-bordas-e-sweep-fakeout-",
  "replaces": null,
  "name": {
   "pt": "Varredura da caixa da Ásia",
   "en": "Asian box sweep",
   "es": "Barrido de la caja de Asia"
  },
  "how": {
   "pt": "Marca a caixa da madrugada (sessão da Ásia); na abertura de Londres, se o preço passa da borda e a vela fecha de volta dentro, entra contra a varredura.",
   "en": "Marks the overnight box (Asian session); at the London open, if price goes past the edge and the candle closes back inside, enters against the sweep.",
   "es": "Marca la caja de la madrugada (sesión de Asia); en la apertura de Londres, si el precio pasa del borde y la vela cierra de vuelta adentro, entra contra el barrido."
  },
  "weak": {
   "pt": "A mais fraca das aprovadas. Tratado com: só nos ativos aprovados, uma por dia e saída no mesmo dia.",
   "en": "The weakest of the approved ones. Handled with: only the approved assets, one a day and a same-day exit.",
   "es": "La más débil de las aprobadas. Tratado con: solo los activos aprobados, una por día y salida el mismo día."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 2 ativos aprovados. Melhores por mês: EURUSD M15 6,8 op +1,6R, US30 M30 3,9 op +1,6R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 2 approved assets. Best per month: EURUSD M15 6.8 op +1.6R, US30 M30 3.9 op +1.6R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 2 activos aprobados. Mejores por mes: EURUSD M15 6,8 op +1,6R, US30 M30 3,9 op +1,6R."
  },
  "stats": {
   "assets": 2,
   "opm": 10.7,
   "best": {
    "sym": "EURUSD",
    "tf": "M15",
    "rpm": 1.6,
    "opm": 6.8
   }
  },
  "perSymbol": {
   "US30": {
    "engine": 25,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 0,
     "e5": 6,
     "e6": 12,
     "e7": 1,
     "e8": 0,
     "hh": 25,
     "gc": 17,
     "tl": 0,
     "sk": 0,
     "tk": 20,
     "tm": 1
    }
   },
   "EURUSD": {
    "engine": 25,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 22,
     "e5": 5,
     "e6": 10,
     "e7": 2,
     "e8": 4,
     "hh": 10,
     "gc": 14,
     "tl": 0,
     "sk": 0,
     "tk": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-orb-nova-york",
  "cortex": "orb-nova-york-rompimento-do-range-de-abertura-crabel-aplicad",
  "replaces": null,
  "name": {
   "pt": "Rompimento da faixa de Nova York",
   "en": "New York opening range breakout",
   "es": "Ruptura del rango de Nueva York"
  },
  "how": {
   "pt": "Faixa de abertura de Nova York (09h30 ou 08h20 NY) e entrada no fechamento fora dela, com os filtros aprovados por ativo.",
   "en": "New York opening range (09:30 or 08:20 NY) and entry on a close outside it, with the filters approved per asset.",
   "es": "Rango de apertura de Nueva York (09:30 u 08:20 NY) y entrada en el cierre fuera de él, con los filtros aprobados por activo."
  },
  "weak": {
   "pt": "Rompimento falso. Tratado com: tendência a favor e saída no mesmo dia.",
   "en": "False breakouts. Handled with: trend in favor and a same-day exit.",
   "es": "Rupturas falsas. Tratado con: tendencia a favor y salida el mismo día."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 10 ativos aprovados. Melhores por mês: XAUUSD M5 15,9 op +2,6R, US500 M15 11,8 op +2,1R, BTCUSD M1 3,5 op +1,9R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 10 approved assets. Best per month: XAUUSD M5 15.9 op +2.6R, US500 M15 11.8 op +2.1R, BTCUSD M1 3.5 op +1.9R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 10 activos aprobados. Mejores por mes: XAUUSD M5 15,9 op +2,6R, US500 M15 11,8 op +2,1R, BTCUSD M1 3,5 op +1,9R."
  },
  "stats": {
   "assets": 10,
   "opm": 70.8,
   "best": {
    "sym": "XAUUSD",
    "tf": "M5",
    "rpm": 2.6,
    "opm": 15.9
   }
  },
  "perSymbol": {
   "GBPUSD": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 500,
     "e5": 30,
     "e8": 1,
     "e6": 2,
     "e7": 25,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "US500": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 570,
     "e5": 30,
     "e8": 1,
     "e6": 1,
     "e7": 50,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "tm": 3,
     "e6": 1,
     "e7": 0,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 570,
     "e5": 15,
     "e8": 1,
     "tm": 1,
     "e6": 0,
     "e7": 0,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "US30": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 500,
     "e5": 15,
     "e8": 1,
     "tm": 3,
     "e6": 2,
     "e7": 25,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 26,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "tm": 1,
     "e6": 1,
     "e7": 25,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   },
   "XAUUSD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "tm": 3,
     "e6": 0,
     "e7": 50,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "e6": 3,
     "e7": 0,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 26,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 570,
     "e5": 30,
     "e8": 1,
     "tm": 3,
     "e6": 1,
     "e7": 50,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 26,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 7,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 570,
     "e5": 5,
     "e8": 1,
     "e6": 1,
     "e7": 0,
     "sk": 10,
     "tk": 20,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-supply-demand",
  "cortex": "supply-demand-zonas-frescas-sam-seiden-odds-enhancers-com-re",
  "replaces": null,
  "name": {
   "pt": "Oferta e demanda",
   "en": "Supply and demand",
   "es": "Oferta y demanda"
  },
  "how": {
   "pt": "Marca as zonas de onde o preço saiu com força (base de velas pequenas + saída forte) e entra no primeiro retorno à zona.",
   "en": "Marks the zones price left with strength (a base of small candles + a strong move out) and enters on the first return to the zone.",
   "es": "Marca las zonas de donde el precio salió con fuerza (base de velas pequeñas + salida fuerte) y entra en el primer regreso a la zona."
  },
  "weak": {
   "pt": "Zona que não segura. Tratado com: stop largo pela volatilidade (a zona é área de entrada, não de stop) e só o primeiro toque.",
   "en": "Zones that don't hold. Handled with: a wide volatility stop (the zone is an entry area, not a stop) and only the first touch.",
   "es": "Zonas que no sostienen. Tratado con: stop amplio por la volatilidad (la zona es área de entrada, no de stop) y solo el primer toque."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 11 ativos aprovados. Melhores por mês: XAUUSD M5 11,6 op +3,1R, EURUSD H1 6,7 op +2,0R, GBPUSD M30 3,6 op +2,0R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 11 approved assets. Best per month: XAUUSD M5 11.6 op +3.1R, EURUSD H1 6.7 op +2.0R, GBPUSD M30 3.6 op +2.0R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 11 activos aprobados. Mejores por mes: XAUUSD M5 11,6 op +3,1R, EURUSD H1 6,7 op +2,0R, GBPUSD M30 3,6 op +2,0R."
  },
  "stats": {
   "assets": 11,
   "opm": 59.1,
   "best": {
    "sym": "XAUUSD",
    "tf": "M5",
    "rpm": 3.1,
    "opm": 11.6
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 24,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 25,
     "e6": 2,
     "e7": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 24,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 15,
     "e6": 0,
     "e7": 3,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 24,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 15,
     "e6": 2,
     "e7": 0,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "US500": {
    "engine": 24,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 25,
     "e6": 1,
     "e7": 1,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 24,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 15,
     "e6": 0,
     "e7": 0,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "US30": {
    "engine": 24,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 25,
     "e6": 0,
     "e7": 3,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 24,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 25,
     "e6": 1,
     "e7": 1,
     "tm": 1,
     "sk": 30,
     "tk": 10,
     "tl": 0
    }
   },
   "GBPJPY": {
    "engine": 24,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 25,
     "e6": 1,
     "e7": 1,
     "sk": 30,
     "tk": 20,
     "tl": 0
    }
   },
   "AUDUSD": {
    "engine": 24,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 15,
     "e6": 1,
     "e7": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 24,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 25,
     "e6": 2,
     "e7": 0,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "EURJPY": {
    "engine": 24,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 15,
     "e6": 1,
     "e7": 3,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-ichimoku",
  "cortex": "ichimoku-kinko-hyo-rompimento-da-nuvem-kumo-com-tenkan-kijun",
  "replaces": null,
  "name": {
   "pt": "Ichimoku",
   "en": "Ichimoku",
   "es": "Ichimoku"
  },
  "how": {
   "pt": "Fechamento atravessa a nuvem (ou tenkan cruza a kijun acima dela), sempre a favor do D1 (trava obrigatória).",
   "en": "Close crosses the cloud (or tenkan crosses kijun above it), always with the D1 trend (mandatory lock).",
   "es": "El cierre atraviesa la nube (o tenkan cruza kijun por encima), siempre a favor de D1 (traba obligatoria)."
  },
  "weak": {
   "pt": "Lateral corta. Tratado com: trava do D1 e nuvem fina.",
   "en": "Choppy ranges. Handled with: the D1 lock and a thin cloud.",
   "es": "Laterales cortan. Tratado con: traba de D1 y nube fina."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 12 ativos aprovados. Melhores por mês: XAUUSD M30 8,1 op +3,0R, NAS100 M15 8,7 op +1,9R, GER40 M30 3,8 op +1,8R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 12 approved assets. Best per month: XAUUSD M30 8.1 op +3.0R, NAS100 M15 8.7 op +1.9R, GER40 M30 3.8 op +1.8R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 12 activos aprobados. Mejores por mes: XAUUSD M30 8,1 op +3,0R, NAS100 M15 8,7 op +1,9R, GER40 M30 3,8 op +1,8R."
  },
  "stats": {
   "assets": 12,
   "opm": 61.3,
   "best": {
    "sym": "XAUUSD",
    "tf": "M30",
    "rpm": 3.0,
    "opm": 8.1
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 7,
     "e5": 22,
     "e7": 44,
     "e6": 1,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 7,
     "e5": 22,
     "e7": 44,
     "e6": 1,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 4,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 20,
     "e5": 60,
     "e7": 120,
     "e6": 15,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 7,
     "e5": 22,
     "e7": 44,
     "e6": 1,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 20,
     "e5": 60,
     "e7": 120,
     "e6": 9,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "US500": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 20,
     "e5": 60,
     "e7": 120,
     "e6": 5,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 9,
     "e5": 26,
     "e7": 52,
     "e6": 1,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCAD": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 7,
     "e5": 22,
     "e7": 44,
     "e6": 1,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "EURJPY": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 7,
     "e5": 22,
     "e7": 44,
     "e6": 10,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 9,
     "e5": 26,
     "e7": 52,
     "e6": 2,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 9,
     "e5": 26,
     "e7": 52,
     "e6": 0,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "GBPUSD": {
    "engine": 36,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 9,
     "e5": 26,
     "e7": 52,
     "e6": 8,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-bollinger-squeeze",
  "cortex": "bollinger-squeeze-rompimento-apos-compressao-filtro-de-tende",
  "replaces": null,
  "name": {
   "pt": "Bollinger espremido",
   "en": "Bollinger squeeze",
   "es": "Bollinger comprimido"
  },
  "how": {
   "pt": "Bandas na largura mais estreita das últimas 100-150 velas e o 1º fechamento fora da banda.",
   "en": "Bands at their narrowest of the last 100-150 candles and the 1st close outside the band.",
   "es": "Bandas en su ancho más estrecho de las últimas 100-150 velas y el 1er cierre fuera de la banda."
  },
  "weak": {
   "pt": "Rompimento falso. Tratado com: idade máxima do aperto e tendência.",
   "en": "False breakouts. Handled with: maximum squeeze age and trend.",
   "es": "Rupturas falsas. Tratado con: edad máxima de la compresión y tendencia."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 15 ativos aprovados. Melhores por mês: BTCUSD M15 8,9 op +3,6R, NAS100 M30 9,5 op +3,0R, XAUUSD M30 6,6 op +3,0R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 15 approved assets. Best per month: BTCUSD M15 8.9 op +3.6R, NAS100 M30 9.5 op +3.0R, XAUUSD M30 6.6 op +3.0R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 15 activos aprobados. Mejores por mes: BTCUSD M15 8,9 op +3,6R, NAS100 M30 9,5 op +3,0R, XAUUSD M30 6,6 op +3,0R."
  },
  "stats": {
   "assets": 15,
   "opm": 84.4,
   "best": {
    "sym": "BTCUSD",
    "tf": "M15",
    "rpm": 3.6,
    "opm": 8.9
   }
  },
  "perSymbol": {
   "NAS100": {
    "engine": 32,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 150,
     "e5": 1,
     "e6": 0,
     "e7": 20,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "XAUUSD": {
    "engine": 32,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 150,
     "e5": 1,
     "e6": 0,
     "e7": 10,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 32,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 100,
     "e5": 1,
     "e6": 1,
     "e7": 5,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 32,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 150,
     "e5": 1,
     "e6": 1,
     "e7": 5,
     "tm": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "USDCAD": {
    "engine": 32,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 100,
     "e5": 1,
     "e6": 0,
     "e7": 5,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "EURUSD": {
    "engine": 32,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 100,
     "e5": 1,
     "e6": 0,
     "e7": 10,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 32,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 150,
     "e5": 1,
     "e6": 0,
     "e7": 5,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 32,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 150,
     "e5": 1,
     "e6": 1,
     "e7": 20,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "GBPUSD": {
    "engine": 32,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 150,
     "e5": 0,
     "e6": 0,
     "e7": 5,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 32,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 100,
     "e5": 1,
     "e6": 0,
     "e7": 10,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 32,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 150,
     "e5": 0,
     "e6": 0,
     "e7": 5,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 32,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 100,
     "e5": 0,
     "e6": 0,
     "e7": 10,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "US500": {
    "engine": 32,
    "trendTf": 60,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 100,
     "e5": 0,
     "e6": 0,
     "e7": 10,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "EURJPY": {
    "engine": 32,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 100,
     "e5": 1,
     "e6": 0,
     "e7": 5,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPJPY": {
    "engine": 32,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 100,
     "e5": 0,
     "e6": 1,
     "e7": 5,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-fibonacci-retracao",
  "cortex": "fibonacci-retracao",
  "replaces": null,
  "name": {
   "pt": "Fibonacci com confirmação",
   "en": "Fibonacci with confirmation",
   "es": "Fibonacci con confirmación"
  },
  "how": {
   "pt": "Depois de um impulso, espera o recuo até o nível de Fibonacci e entra quando uma vela do tempo menor fura o nível e fecha de volta a favor.",
   "en": "After an impulse, waits for the pullback to the Fibonacci level and enters when a lower-timeframe candle pierces it and closes back in favor.",
   "es": "Tras un impulso, espera el retroceso al nivel de Fibonacci y entra cuando una vela de la temporalidad menor lo perfora y cierra de vuelta a favor."
  },
  "weak": {
   "pt": "O recuo vira reversão. Tratado com: invalida se passar do nível fundo ou do topo.",
   "en": "The pullback becomes a reversal. Handled with: invalidated past the deep level or the extreme.",
   "es": "El retroceso se vuelve reversión. Tratado con: se invalida si pasa del nivel profundo o del extremo."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 15 ativos aprovados. Melhores por mês: NAS100 M15 17,6 op +3,2R, GER40 M15 13,5 op +2,8R, US30 M5 12,5 op +2,4R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 15 approved assets. Best per month: NAS100 M15 17.6 op +3.2R, GER40 M15 13.5 op +2.8R, US30 M5 12.5 op +2.4R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 15 activos aprobados. Mejores por mes: NAS100 M15 17,6 op +3,2R, GER40 M15 13,5 op +2,8R, US30 M5 12,5 op +2,4R."
  },
  "stats": {
   "assets": 15,
   "opm": 101.6,
   "best": {
    "sym": "NAS100",
    "tf": "M15",
    "rpm": 3.2,
    "opm": 17.6
   }
  },
  "perSymbol": {
   "US30": {
    "engine": 14,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 236,
     "e5": 1,
     "e6": 1,
     "sk": 30,
     "tk": 20,
     "e7": 0,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 14,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 500,
     "e5": 5,
     "e6": 0,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 30,
     "e7": 0,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 14,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 236,
     "e5": 5,
     "e6": 0,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 30,
     "e7": 0,
     "tl": 0
    }
   },
   "XAUUSD": {
    "engine": 14,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 236,
     "e5": 5,
     "e6": 0,
     "tm": 3,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 30,
     "e7": 0,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 14,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 618,
     "e5": 5,
     "e6": 0,
     "tm": 3,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 10,
     "tk": 0,
     "e7": 4,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 14,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 12,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 500,
     "e5": 5,
     "e6": 1,
     "tm": 1,
     "sk": 30,
     "tk": 20,
     "e7": 0,
     "tl": 1
    }
   },
   "US500": {
    "engine": 14,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 500,
     "e5": 5,
     "e6": 0,
     "tm": 3,
     "sk": 10,
     "tk": 0,
     "e7": 4,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 14,
    "trendTf": 15,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 2,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 680,
     "e5": 1,
     "e6": 1,
     "tm": 3,
     "sk": 20,
     "tk": 30,
     "e7": 0,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 14,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 7,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 618,
     "e5": 5,
     "e6": 0,
     "tm": 3,
     "sk": 30,
     "tk": 30,
     "e7": 0,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 14,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 6,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 618,
     "e5": 1,
     "e6": 1,
     "sk": 10,
     "tk": 30,
     "e7": 0,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 14,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 500,
     "e5": 5,
     "e6": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 10,
     "tk": 30,
     "e7": 0,
     "tl": 1
    }
   },
   "GBPJPY": {
    "engine": 14,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 786,
     "e5": 5,
     "e6": 0,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 20,
     "e7": 0,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 14,
    "trendTf": 15,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 618,
     "e5": 5,
     "e6": 0,
     "tm": 3,
     "sk": 10,
     "tk": 0,
     "e7": 4,
     "tl": 0
    }
   },
   "NZDUSD": {
    "engine": 14,
    "trendTf": 15,
    "pairStartHour": 7,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 236,
     "e5": 5,
     "e6": 0,
     "tm": 3,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 30,
     "e7": 0,
     "tl": 1
    }
   },
   "AUDUSD": {
    "engine": 14,
    "trendTf": 0,
    "pairStartHour": 12,
    "pairEndHour": 17,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 382,
     "e5": 5,
     "e6": 0,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 10,
     "tk": 30,
     "e7": 0,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-lta-ltb",
  "cortex": "lta-ltb",
  "replaces": null,
  "name": {
   "pt": "LTA e LTB",
   "en": "Trendlines",
   "es": "Líneas de tendencia"
  },
  "how": {
   "pt": "Linhas automáticas dos topos/fundos; entra no rompimento no 3º-4º toque (o modo principal) ou na retração com o D1 a favor.",
   "en": "Automatic lines from highs/lows; enters the breakout at the 3rd-4th touch (main mode) or the pullback with the D1 in favor.",
   "es": "Líneas automáticas de máximos/mínimos; entra en la ruptura en el 3er-4º toque (modo principal) o en el retroceso con D1 a favor."
  },
  "weak": {
   "pt": "Linha que só encosta. Tratado com: rompimento por fechamento e trava do D1 na retração.",
   "en": "Lines that only touch. Handled with: breakout on a close and the D1 lock on pullbacks.",
   "es": "Líneas que solo tocan. Tratado con: ruptura por cierre y traba de D1 en el retroceso."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 14 ativos aprovados. Melhores por mês: XAUUSD H1 9,2 op +5,1R, US30 M5 17,1 op +3,4R, AUDUSD M5 7,7 op +2,3R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 14 approved assets. Best per month: XAUUSD H1 9.2 op +5.1R, US30 M5 17.1 op +3.4R, AUDUSD M5 7.7 op +2.3R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 14 activos aprobados. Mejores por mes: XAUUSD H1 9,2 op +5,1R, US30 M5 17,1 op +3,4R, AUDUSD M5 7,7 op +2,3R."
  },
  "stats": {
   "assets": 14,
   "opm": 88.4,
   "best": {
    "sym": "XAUUSD",
    "tf": "H1",
    "rpm": 5.1,
    "opm": 9.2
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 16,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 3,
     "e5": 1,
     "e6": 0,
     "e7": 99,
     "e8": 0,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 16,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 5,
     "e5": 1,
     "e6": 0,
     "e7": 99,
     "e8": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "XTIUSD": {
    "engine": 16,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 3,
     "e5": 1,
     "e6": 1,
     "e7": 2,
     "e8": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 16,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 3,
     "e5": 1,
     "e6": 1,
     "e7": 2,
     "e8": 0,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 16,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e5": 1,
     "e6": 0,
     "e7": 99,
     "e8": 1,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 16,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 3,
     "e5": 1,
     "e6": 1,
     "e7": 2,
     "e8": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 16,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 3,
     "e5": 0,
     "e6": 1,
     "e7": 1,
     "e8": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "XAGUSD": {
    "engine": 16,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 3,
     "e5": 0,
     "e6": 1,
     "e7": 2,
     "e8": 1,
     "tm": 1,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "AUDUSD": {
    "engine": 16,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 3,
     "e5": 0,
     "e6": 2,
     "e7": 2,
     "e8": 0,
     "tm": 1,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "BTCUSD": {
    "engine": 16,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 3,
     "e5": 1,
     "e6": 1,
     "e7": 2,
     "e8": 0,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCHF": {
    "engine": 16,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 5,
     "e5": 1,
     "e6": 1,
     "e7": 1,
     "e8": 0,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 16,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 3,
     "e5": 1,
     "e6": 3,
     "e7": 99,
     "e8": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPJPY": {
    "engine": 16,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 3,
     "e5": 1,
     "e6": 3,
     "e7": 99,
     "e8": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 16,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 1,
     "e6": 0,
     "e7": 99,
     "e8": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-ima-topos-fundos",
  "cortex": "ima-topos-fundos",
  "replaces": null,
  "name": {
   "pt": "Ímã de topos e fundos",
   "en": "Highs and lows magnet",
   "es": "Imán de máximos y mínimos"
  },
  "how": {
   "pt": "Depois de um rompimento forte, vai buscar o topo/fundo intacto do tempo maior (H4/D1) que está à frente.",
   "en": "After a strong breakout, goes after the intact higher-timeframe high/low (H4/D1) ahead.",
   "es": "Tras una ruptura fuerte, va a buscar el máximo/mínimo intacto de la temporalidad mayor (H4/D1) que está adelante."
  },
  "weak": {
   "pt": "Acerto baixo. Tratado com: alvo no ímã e risco menor por operação.",
   "en": "Low win rate. Handled with: target at the magnet and lower risk per trade.",
   "es": "Acierto bajo. Tratado con: objetivo en el imán y riesgo menor por operación."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 11 ativos aprovados. Melhores por mês: NAS100 M1 4,7 op +4,1R, GER40 M5 12,6 op +3,6R, US30 M30 12,9 op +2,8R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 11 approved assets. Best per month: NAS100 M1 4.7 op +4.1R, GER40 M5 12.6 op +3.6R, US30 M30 12.9 op +2.8R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 11 activos aprobados. Mejores por mes: NAS100 M1 4,7 op +4,1R, GER40 M5 12,6 op +3,6R, US30 M30 12,9 op +2,8R."
  },
  "stats": {
   "assets": 11,
   "opm": 71.7,
   "best": {
    "sym": "NAS100",
    "tf": "M1",
    "rpm": 4.1,
    "opm": 4.7
   }
  },
  "perSymbol": {
   "US30": {
    "engine": 17,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 6,
     "e6": 20,
     "sk": 20,
     "tk": 30,
     "e7": 0,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 17,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 10,
     "e5": 6,
     "e6": 80,
     "tk": 0,
     "e7": 3,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 17,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 8,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 15,
     "e5": 4,
     "e6": 20,
     "tm": 1,
     "sk": 10,
     "tk": 0,
     "e7": 2,
     "tl": 1
    }
   },
   "EURJPY": {
    "engine": 17,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 10,
     "e5": 4,
     "e6": 80,
     "tm": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 0,
     "e7": 2,
     "tl": 1
    }
   },
   "US500": {
    "engine": 17,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 15,
     "e5": 2,
     "e6": 20,
     "tk": 30,
     "e7": 1,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 17,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 15,
     "e5": 4,
     "e6": 40,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 10,
     "tk": 0,
     "e7": 2,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 17,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 4,
     "e6": 20,
     "tm": 1,
     "sk": 10,
     "tk": 0,
     "e7": 2,
     "tl": 0
    }
   },
   "USDCHF": {
    "engine": 17,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 6,
     "e6": 40,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 0,
     "e7": 2,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 17,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 15,
     "e5": 4,
     "e6": 80,
     "tk": 30,
     "e7": 1,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 17,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 2,
     "e6": 80,
     "sk": 10,
     "tk": 0,
     "e7": 2,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 17,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 4,
     "e6": 40,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 0,
     "e7": 2,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-estocastico-extremos",
  "cortex": "estocastico-extremos",
  "replaces": null,
  "name": {
   "pt": "Estocástico nos extremos",
   "en": "Stochastic extremes",
   "es": "Estocástico en los extremos"
  },
  "how": {
   "pt": "Estocástico sai da zona extrema perto de zona do H1/D1 ou com o tempo maior esticado (nunca puro).",
   "en": "Stochastic leaves the extreme zone near an H1/D1 zone or with the higher timeframe stretched (never plain).",
   "es": "El estocástico sale de la zona extrema cerca de una zona de H1/D1 o con la temporalidad mayor estirada (nunca puro)."
  },
  "weak": {
   "pt": "Tendência forte segue esticada. Tratado com: só com filtros.",
   "en": "Strong trends stay stretched. Handled with: filters only.",
   "es": "La tendencia fuerte sigue estirada. Tratado con: solo con filtros."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 14 ativos aprovados. Melhores por mês: US30 M5 14,2 op +3,8R, GBPJPY M30 9,5 op +2,7R, USDJPY M30 12,8 op +2,5R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 14 approved assets. Best per month: US30 M5 14.2 op +3.8R, GBPJPY M30 9.5 op +2.7R, USDJPY M30 12.8 op +2.5R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 14 activos aprobados. Mejores por mes: US30 M5 14,2 op +3,8R, GBPJPY M30 9,5 op +2,7R, USDJPY M30 12,8 op +2,5R."
  },
  "stats": {
   "assets": 14,
   "opm": 97.0,
   "best": {
    "sym": "US30",
    "tf": "M5",
    "rpm": 3.8,
    "opm": 14.2
   }
  },
  "perSymbol": {
   "US30": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 5,
     "e5": 10,
     "e6": 0,
     "e7": 0,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "XAUUSD": {
    "engine": 18,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 10,
     "e6": 0,
     "e7": 0,
     "tm": 1,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 5,
     "e5": 10,
     "e6": 0,
     "e7": 1,
     "aa": 1,
     "ap": 14,
     "av": 25,
     "am": 7,
     "sk": 30,
     "tk": 30,
     "tl": 0
    }
   },
   "US500": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 14,
     "e5": 10,
     "e6": 0,
     "e7": 1,
     "sk": 10,
     "tk": 30,
     "tl": 0
    }
   },
   "XTIUSD": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 14,
     "e5": 10,
     "e6": 1,
     "e7": 0,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "EURUSD": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 20,
     "e6": 0,
     "e7": 0,
     "aa": 1,
     "ap": 14,
     "av": 25,
     "am": 7,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDJPY": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e5": 20,
     "e6": 0,
     "e7": 1,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 20,
     "e6": 1,
     "e7": 0,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   },
   "GBPUSD": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 5,
     "e5": 20,
     "e6": 0,
     "e7": 1,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCAD": {
    "engine": 18,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 14,
     "e5": 20,
     "e6": 1,
     "e7": 0,
     "tm": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 14,
     "e5": 20,
     "e6": 1,
     "e7": 0,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 14,
     "e5": 20,
     "e6": 0,
     "e7": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 20,
     "tl": 1
    }
   },
   "GBPJPY": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 14,
     "e5": 10,
     "e6": 0,
     "e7": 0,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "NZDUSD": {
    "engine": 18,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 5,
     "e5": 10,
     "e6": 1,
     "e7": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "lz": 1,
     "lk": 10,
     "ld": 10,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-macd",
  "cortex": "macd",
  "replaces": null,
  "name": {
   "pt": "MACD",
   "en": "MACD",
   "es": "MACD"
  },
  "how": {
   "pt": "Cruzamento do MACD com o sinal (ou divergência), sempre com a trava do tempo maior.",
   "en": "MACD signal cross (or divergence), always with the higher-timeframe lock.",
   "es": "Cruce del MACD con la señal (o divergencia), siempre con la traba de la temporalidad mayor."
  },
  "weak": {
   "pt": "Ganho concentrado nas compras. Tratado com: trava obrigatória do tempo maior.",
   "en": "Gains concentrated in buys. Handled with: a mandatory higher-timeframe lock.",
   "es": "Ganancia concentrada en las compras. Tratado con: traba obligatoria de la temporalidad mayor."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 13 ativos aprovados. Melhores por mês: XAUUSD H1 14,5 op +5,7R, BTCUSD M5 7,9 op +2,7R, US30 M30 9,0 op +2,6R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 13 approved assets. Best per month: XAUUSD H1 14.5 op +5.7R, BTCUSD M5 7.9 op +2.7R, US30 M30 9.0 op +2.6R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 13 activos aprobados. Mejores por mes: XAUUSD H1 14,5 op +5,7R, BTCUSD M5 7,9 op +2,7R, US30 M30 9,0 op +2,6R."
  },
  "stats": {
   "assets": 13,
   "opm": 89.2,
   "best": {
    "sym": "XAUUSD",
    "tf": "H1",
    "rpm": 5.7,
    "opm": 14.5
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 19,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 12,
     "e5": 26,
     "e7": 9,
     "e6": 0,
     "tm": 1,
     "e8": 0,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "GER40": {
    "engine": 19,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 12,
     "e5": 26,
     "e7": 9,
     "e6": 0,
     "e8": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "US500": {
    "engine": 19,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 8,
     "e5": 21,
     "e7": 5,
     "e6": 0,
     "tm": 1,
     "e8": 4,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 19,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 8,
     "e5": 21,
     "e7": 5,
     "e6": 1,
     "e8": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 19,
    "trendTf": 60,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 12,
     "e5": 26,
     "e7": 9,
     "e6": 2,
     "tm": 1,
     "e8": 0,
     "sk": 20,
     "tk": 30,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 19,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 8,
     "e5": 21,
     "e7": 5,
     "e6": 0,
     "tm": 1,
     "e8": 4,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "EURJPY": {
    "engine": 19,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 12,
     "e5": 26,
     "e7": 9,
     "e6": 0,
     "tm": 1,
     "e8": 2,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "NZDUSD": {
    "engine": 19,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 12,
     "e5": 26,
     "e7": 9,
     "e6": 0,
     "e8": 5,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "USDJPY": {
    "engine": 19,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 12,
     "e5": 26,
     "e7": 9,
     "e6": 1,
     "e8": 1,
     "sk": 20,
     "tk": 30,
     "tl": 1
    }
   },
   "XTIUSD": {
    "engine": 19,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 8,
     "e5": 21,
     "e7": 5,
     "e6": 0,
     "tm": 1,
     "e8": 2,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCAD": {
    "engine": 19,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 8,
     "e5": 21,
     "e7": 5,
     "e6": 2,
     "e8": 3,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "EURUSD": {
    "engine": 19,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 12,
     "e5": 26,
     "e7": 9,
     "e6": 2,
     "tm": 1,
     "e8": 0,
     "sk": 30,
     "tk": 30,
     "tl": 1
    }
   },
   "AUDUSD": {
    "engine": 19,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 8,
     "e5": 21,
     "e7": 5,
     "e6": 2,
     "e8": 3,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-fractais",
  "cortex": "fractais",
  "replaces": null,
  "name": {
   "pt": "Fractais",
   "en": "Fractals",
   "es": "Fractales"
  },
  "how": {
   "pt": "Rompimento do último fractal (do próprio tempo ou do maior), com o Jacaré a favor onde aprovado e trava do tempo maior.",
   "en": "Breakout of the last fractal (own or higher timeframe), with the Alligator in favor where approved and the higher-timeframe lock.",
   "es": "Ruptura del último fractal (de la propia temporalidad o de la mayor), con el Alligator a favor donde se aprobó y traba de la temporalidad mayor."
  },
  "weak": {
   "pt": "Ganho concentrado nas compras. Tratado com: trava do tempo maior.",
   "en": "Gains concentrated in buys. Handled with: the higher-timeframe lock.",
   "es": "Ganancia concentrada en las compras. Tratado con: traba de la temporalidad mayor."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 7 ativos aprovados. Melhores por mês: XAUUSD M30 14,0 op +6,0R, GER40 H1 10,6 op +3,5R, US30 H1 8,5 op +2,6R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 7 approved assets. Best per month: XAUUSD M30 14.0 op +6.0R, GER40 H1 10.6 op +3.5R, US30 H1 8.5 op +2.6R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 7 activos aprobados. Mejores por mes: XAUUSD M30 14,0 op +6,0R, GER40 H1 10,6 op +3,5R, US30 H1 8,5 op +2,6R."
  },
  "stats": {
   "assets": 7,
   "opm": 51.6,
   "best": {
    "sym": "XAUUSD",
    "tf": "M30",
    "rpm": 6.0,
    "opm": 14.0
   }
  },
  "perSymbol": {
   "GER40": {
    "engine": 21,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 2,
     "e6": 0,
     "e8": 0,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "XAUUSD": {
    "engine": 21,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 2,
     "e6": 1,
     "e8": 0,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCHF": {
    "engine": 21,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 3,
     "e6": 0,
     "e8": 1,
     "tm": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "US30": {
    "engine": 21,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 2,
     "e6": 0,
     "e8": 0,
     "tm": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "GBPUSD": {
    "engine": 21,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 2,
     "e6": 1,
     "e8": 1,
     "tm": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 30,
     "tk": 20,
     "tl": 0
    }
   },
   "NAS100": {
    "engine": 21,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 2,
     "e6": 0,
     "e8": 1,
     "tm": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "XAGUSD": {
    "engine": 21,
    "trendTf": 240,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 2,
     "e6": 1,
     "e8": 1,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-parabolico-sar",
  "cortex": "parabolico-sar",
  "replaces": null,
  "name": {
   "pt": "Parabólico SAR",
   "en": "Parabolic SAR",
   "es": "Parabólico SAR"
  },
  "how": {
   "pt": "Virada do SAR no H1/M30 a favor da tendência, com saída fixa.",
   "en": "SAR flip on H1/M30 with the trend, with a fixed exit.",
   "es": "Giro del SAR en H1/M30 a favor de la tendencia, con salida fija."
  },
  "weak": {
   "pt": "SAR puro perde. Tratado com: trava de tendência e saída fixa (o SAR não é usado como saída).",
   "en": "Plain SAR loses. Handled with: a trend lock and a fixed exit (SAR isn't used as the exit).",
   "es": "El SAR puro pierde. Tratado con: traba de tendencia y salida fija (el SAR no se usa como salida)."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 8 ativos aprovados. Melhores por mês: XAUUSD H1 8,1 op +3,1R, US30 M30 10,2 op +2,8R, BTCUSD M30 13,2 op +2,4R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 8 approved assets. Best per month: XAUUSD H1 8.1 op +3.1R, US30 M30 10.2 op +2.8R, BTCUSD M30 13.2 op +2.4R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 8 activos aprobados. Mejores por mes: XAUUSD H1 8,1 op +3,1R, US30 M30 10,2 op +2,8R, BTCUSD M30 13,2 op +2,4R."
  },
  "stats": {
   "assets": 8,
   "opm": 63.1,
   "best": {
    "sym": "XAUUSD",
    "tf": "H1",
    "rpm": 3.1,
    "opm": 8.1
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 22,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 10,
     "e6": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "GER40": {
    "engine": 22,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 10,
     "e5": 10,
     "e6": 0,
     "tm": 1,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   },
   "US500": {
    "engine": 22,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 10,
     "e6": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "BTCUSD": {
    "engine": 22,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 20,
     "e5": 20,
     "e6": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "USDCAD": {
    "engine": 22,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 20,
     "e5": 20,
     "e6": 1,
     "tm": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US30": {
    "engine": 22,
    "trendTf": 240,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 10,
     "e5": 10,
     "e6": 1,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 1
    }
   },
   "XAGUSD": {
    "engine": 22,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 20,
     "e5": 20,
     "e6": 1,
     "tm": 1,
     "aa": 1,
     "ap": 14,
     "av": 20,
     "am": 1,
     "sk": 30,
     "tk": 50,
     "tl": 1
    }
   },
   "NAS100": {
    "engine": 22,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 96,
    "direction": 0,
    "recipe": {
     "et": 60,
     "e4": 20,
     "e5": 20,
     "e6": 1,
     "tm": 1,
     "aa": 1,
     "ap": 14,
     "av": 25,
     "am": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-correlacao-pares",
  "cortex": "correlacao-pares",
  "replaces": null,
  "name": {
   "pt": "Um puxa o outro",
   "en": "Lead-lag",
   "es": "Uno arrastra al otro"
  },
  "how": {
   "pt": "Quando o ativo líder (ex.: prata) faz uma vela forte e o parceiro (ouro) ainda não andou, entra no parceiro.",
   "en": "When the leader (e.g. silver) makes a strong candle and the partner (gold) hasn't moved yet, enters the partner.",
   "es": "Cuando el líder (ej.: plata) hace una vela fuerte y el compañero (oro) aún no se movió, entra en el compañero."
  },
  "weak": {
   "pt": "Correlação que quebra. Tratado com: só os 6 pares aprovados e correlação mínima.",
   "en": "Correlation that breaks. Handled with: only the 6 approved pairs and a minimum correlation.",
   "es": "Correlación que se rompe. Tratado con: solo los 6 pares aprobados y correlación mínima."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 com custo (ajuste 2024-25 + prova 2026, os 3 anos positivos): 6 ativos aprovados. Melhores por mês: XAUUSD M30 9,7 op +5,3R, US500 M5 4,4 op +2,3R, EURUSD M30 8,2 op +2,1R.",
   "en": "2024-2026 lab with costs (fit 2024-25 + 2026 proof, all 3 years positive): 6 approved assets. Best per month: XAUUSD M30 9.7 op +5.3R, US500 M5 4.4 op +2.3R, EURUSD M30 8.2 op +2.1R.",
   "es": "Laboratorio 2024-2026 con costos (ajuste 2024-25 + prueba 2026, los 3 años positivos): 6 activos aprobados. Mejores por mes: XAUUSD M30 9,7 op +5,3R, US500 M5 4,4 op +2,3R, EURUSD M30 8,2 op +2,1R."
  },
  "stats": {
   "assets": 6,
   "opm": 33.8,
   "best": {
    "sym": "XAUUSD",
    "tf": "M30",
    "rpm": 5.3,
    "opm": 9.7
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 23,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 1,
     "e6": 10,
     "e5": 0,
     "sk": 10,
     "tk": 30,
     "tl": 1
    }
   },
   "GBPJPY": {
    "engine": 23,
    "trendTf": 1440,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 2,
     "e6": 10,
     "e5": 0,
     "tm": 1,
     "sk": 20,
     "tk": 50,
     "tl": 1
    }
   },
   "US30": {
    "engine": 23,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 15,
     "e4": 3,
     "e6": 15,
     "e5": 0,
     "sk": 20,
     "tk": 50,
     "tl": 0
    }
   },
   "US500": {
    "engine": 23,
    "trendTf": 1440,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 24,
    "direction": 0,
    "recipe": {
     "et": 5,
     "e4": 4,
     "e6": 10,
     "e5": 70,
     "tm": 1,
     "sk": 10,
     "tk": 50,
     "tl": 0
    }
   },
   "USDCAD": {
    "engine": 23,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 5,
     "e6": 10,
     "e5": 0,
     "sk": 20,
     "tk": 20,
     "tl": 0
    }
   },
   "EURUSD": {
    "engine": 23,
    "trendTf": 0,
    "pairStartHour": 7,
    "pairEndHour": 20,
    "maxHold": 48,
    "direction": 0,
    "recipe": {
     "et": 30,
     "e4": 6,
     "e6": 10,
     "e5": 0,
     "sk": 30,
     "tk": 50,
     "tl": 0
    }
   }
  },
  "room": false
 },
 {
  "id": "v8-grade-tendencia",
  "cortex": "grade-tendencia",
  "replaces": null,
  "name": {
   "pt": "Grade a favor da tendência",
   "en": "Trend-following grid",
   "es": "Rejilla a favor de la tendencia"
  },
  "how": {
   "pt": "Abre a favor da tendência do D1 e soma entradas a cada 0,2 da volatilidade do dia contra a pior, cada uma com alvo próprio; stop da cesta conhecido desde o início.",
   "en": "Opens with the D1 trend and adds entries every 0.2 of the day's volatility against the worst one, each with its own target; the basket stop is known from the start.",
   "es": "Abre a favor de la tendencia de D1 y suma entradas cada 0,2 de la volatilidad del día contra la peor, cada una con objetivo propio; el stop de la canasta se conoce desde el inicio."
  },
  "weak": {
   "pt": "Sequência contra a tendência. Tratado com: só a favor do D1, máximo de 8 entradas e ciclo de 72 h.",
   "en": "Runs against the trend. Handled with: only with the D1 trend, at most 8 entries and a 72 h cycle.",
   "es": "Rachas contra la tendencia. Tratado con: solo a favor de D1, máximo 8 entradas y ciclo de 72 h."
  },
  "proof": {
   "pt": "Laboratório 2024-2026 no ouro: prova 2026 com 94% de acerto e fator 1,38; queda máxima 1,6R.",
   "en": "2024-2026 gold lab: 2026 proof with 94% win rate and profit factor 1.38; max drawdown 1.6R.",
   "es": "Laboratorio 2024-2026 en el oro: prueba 2026 con 94% de acierto y factor 1,38; caída máxima 1,6R."
  },
  "stats": {
   "assets": 1,
   "opm": null,
   "best": {
    "sym": "XAUUSD",
    "tf": "M1",
    "rpm": null,
    "opm": null
   }
  },
  "perSymbol": {
   "XAUUSD": {
    "engine": 15,
    "trendTf": 0,
    "pairStartHour": 0,
    "pairEndHour": 24,
    "maxHold": 240,
    "direction": 0,
    "recipe": {
     "et": 1,
     "e4": 1,
     "e5": 20,
     "e6": 5,
     "e7": 8,
     "e8": 50,
     "gh": 717,
     "gc": 72
    }
   }
  },
  "room": false
 }
];
