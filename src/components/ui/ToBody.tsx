"use client";

import { createPortal } from "react-dom";

// Coloca o conteúdo direto no <body>. Usado nos avisos e menus "fixos na tela" que ficam dentro do topo do painel: o topo tem
// desfoque de fundo (backdrop-blur), e isso prende o "fixed" na faixa do topo em vez da tela inteira (aviso torto no celular).
export function ToBody({ children }: { children: React.ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
