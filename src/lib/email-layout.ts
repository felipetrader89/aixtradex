// MODELO DE EMAIL DA MARCA (2026-12-04, pedido do Alesson): cabeçalho com o logo e a linha verde, cartão azul-marinho sobre fundo
// mais escuro, botão verde-menta e rodapé com contato e aviso de risco. HTML de email = tabelas e estilo dentro de cada tag (é o que
// Gmail, Outlook e iPhone mostram igual). Sem "server-only": a prévia do admin e os testes podem montar o HTML também.
// Cores do identidade/design-guide.md: fundo #0B1929, cartão #122336, destaque #33D6A0 → #0E6B52, texto branco/prata #C9D2D8.

export type EmailLang = "pt" | "en" | "es";

const SITE = "https://app.aixtradex.com";
const LOGO = `${SITE}/identidade/ai_x_tradex_logo_transparente_2x.png`;
const C = { page: "#07111c", card: "#122336", cardIn: "#0e1d2e", line: "#1f3a52", mint: "#33D6A0", mintDark: "#0E6B52", ink: "#FFFFFF", silver: "#C9D2D8", dim: "#8aa0b3" };
const FONT = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FOOT: Record<EmailLang, { help: string; risk: string; why: string }> = {
  pt: {
    help: "Dúvidas? Fale comigo direto no Telegram ou responda este email.",
    risk: "Operar no mercado financeiro envolve risco. Resultados passados não garantem resultados futuros.",
    why: "Você recebeu este email porque tem cadastro na Ai X TradeX.",
  },
  en: {
    help: "Questions? Message me directly on Telegram or just reply to this email.",
    risk: "Trading in the financial markets involves risk. Past results do not guarantee future results.",
    why: "You received this email because you have an account at Ai X TradeX.",
  },
  es: {
    help: "¿Dudas? Escríbeme directo por Telegram o responde este email.",
    risk: "Operar en el mercado financiero implica riesgo. Los resultados pasados no garantizan resultados futuros.",
    why: "Recibiste este email porque tienes registro en Ai X TradeX.",
  },
};

export type EmailBlock =
  | { kind: "p"; html: string } // parágrafo (html já escapado)
  | { kind: "facts"; title?: string; rows: [string, string][] } // quadro de dados (rótulo, valor)
  | { kind: "steps"; title?: string; items: string[] } // passos numerados (html já escapado)
  | { kind: "button"; href: string; label: string }
  | { kind: "note"; html: string } // aviso pequeno em destaque
  | { kind: "code"; code: string }; // código de acesso grande

function block(b: EmailBlock): string {
  if (b.kind === "code")
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px"><tr><td align="center" style="background:${C.cardIn};border:1px solid ${C.mint};border-radius:14px;padding:22px 10px"><span style="font-family:Consolas,'Courier New',monospace;font-size:38px;font-weight:800;letter-spacing:10px;color:${C.mint}">${esc(b.code)}</span></td></tr></table>`;
  if (b.kind === "p") return `<p style="margin:0 0 16px;${FONT};font-size:15px;line-height:1.65;color:${C.silver}">${b.html}</p>`;
  if (b.kind === "note")
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr><td style="border-left:3px solid ${C.mint};background:${C.cardIn};border-radius:8px;padding:12px 14px;${FONT};font-size:13px;line-height:1.55;color:${C.silver}">${b.html}</td></tr></table>`;
  if (b.kind === "button")
    return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:8px auto 24px"><tr><td align="center" bgcolor="${C.mint}" style="border-radius:999px;background:${C.mint};background-image:linear-gradient(135deg,${C.mint},${C.mintDark})">
<a href="${esc(b.href)}" target="_blank" style="display:inline-block;padding:14px 34px;${FONT};font-size:15px;font-weight:700;color:#06231a;text-decoration:none;border-radius:999px">${esc(b.label)} &rarr;</a></td></tr></table>`;
  if (b.kind === "facts") {
    const rows = b.rows
      .map(
        ([k, v], i) =>
          `<tr><td style="padding:10px 14px;${FONT};font-size:13px;color:${C.dim};${i ? `border-top:1px solid ${C.line};` : ""}">${esc(k)}</td><td align="right" style="padding:10px 14px;${FONT};font-size:14px;font-weight:600;color:${C.ink};${i ? `border-top:1px solid ${C.line};` : ""}">${esc(v)}</td></tr>`,
      )
      .join("");
    return `${b.title ? `<p style="margin:4px 0 8px;${FONT};font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${C.mint}">${esc(b.title)}</p>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;background:${C.cardIn};border:1px solid ${C.line};border-radius:12px;border-collapse:separate">${rows}</table>`;
  }
  // steps
  const items = b.items
    .map(
      (it, i) =>
        `<tr><td valign="top" width="34" style="padding:0 0 12px"><div style="width:26px;height:26px;line-height:26px;border-radius:999px;background:${C.mint};text-align:center;${FONT};font-size:13px;font-weight:800;color:#06231a">${i + 1}</div></td>
<td valign="top" style="padding:3px 0 12px;${FONT};font-size:14px;line-height:1.55;color:${C.silver}">${it}</td></tr>`,
    )
    .join("");
  return `${b.title ? `<p style="margin:4px 0 12px;${FONT};font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${C.mint}">${esc(b.title)}</p>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px">${items}</table>`;
}

// Monta o email inteiro. preheader = a linha cinza que aparece ao lado do assunto na caixa de entrada.
export function brandEmail({ lang, preheader, eyebrow, title, blocks }: { lang: EmailLang; preheader: string; eyebrow?: string; title: string; blocks: EmailBlock[] }) {
  const f = FOOT[lang];
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.page}" bgcolor="${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.page}" style="background:${C.page};background-image:radial-gradient(ellipse at top,#13304a 0%,${C.page} 60%)">
<tr><td align="center" style="padding:28px 12px 36px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
  <tr><td align="center" style="padding:6px 0 18px"><a href="${SITE}" target="_blank"><img src="${LOGO}" width="220" alt="Ai X TradeX" style="display:block;width:220px;max-width:70%;height:auto;border:0"></a></td></tr>
  <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:18px;overflow:hidden">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td height="3" style="height:3px;line-height:3px;font-size:0;background:${C.mint};background-image:linear-gradient(90deg,transparent,${C.mint},transparent)">&nbsp;</td></tr>
      <tr><td style="padding:30px 32px 10px">
        ${eyebrow ? `<p style="margin:0 0 8px;${FONT};font-size:11px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:${C.mint}">${esc(eyebrow)}</p>` : ""}
        <h1 style="margin:0 0 18px;${FONT};font-size:24px;line-height:1.3;font-weight:800;color:${C.ink}">${esc(title)}</h1>
        ${blocks.map(block).join("\n")}
      </td></tr>
    </table>
  </td></tr>
  <tr><td align="center" style="padding:22px 20px 0">
    <p style="margin:0 0 10px;${FONT};font-size:13px;line-height:1.6;color:${C.silver}">${esc(f.help)}</p>
    <p style="margin:0 0 14px;${FONT};font-size:13px;line-height:1.6">
      <a href="https://t.me/AlessonFelipe89" style="color:${C.mint};text-decoration:none;font-weight:600">Telegram @AlessonFelipe89</a>
      <span style="color:${C.line}">&nbsp;|&nbsp;</span>
      <a href="mailto:support@aixtradex.com" style="color:${C.mint};text-decoration:none;font-weight:600">support@aixtradex.com</a>
      <span style="color:${C.line}">&nbsp;|&nbsp;</span>
      <a href="${SITE}" style="color:${C.mint};text-decoration:none;font-weight:600">app.aixtradex.com</a>
    </p>
    <p style="margin:0 0 6px;${FONT};font-size:11px;line-height:1.5;color:${C.dim}">${esc(f.risk)}</p>
    <p style="margin:0;${FONT};font-size:11px;line-height:1.5;color:${C.dim}">${esc(f.why)} &copy; ${new Date().getUTCFullYear()} Ai X TradeX</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

// ---------------------------------------------------------------- BOAS-VINDAS (cliente antigo / licença criada pelo admin)
export type WelcomeData = { lang: EmailLang; name: string | null; greetFull?: boolean; email: string; plan: "monthly" | "lifetime" | "trial"; expiresAt: Date | null; maxAccounts: number; accounts: string[] };

const W = {
  pt: {
    subject: "Bem-vindo à Ai X TradeX - seu acesso está liberado",
    pre: "Sua licença já está ativa. Entre com o seu email e comece a usar as ferramentas.",
    eyebrow: "Acesso liberado",
    title: (n: string) => (n ? `Bem-vindo, ${n}!` : "Bem-vindo à Ai X TradeX!"),
    intro:
      "Seu cadastro está pronto e a sua licença já está ativa. A partir de agora você acompanha tudo pelo portal novo, no computador ou no celular: o robô Ai X PULSE RS, a Sala de Sinais com placar aberto, o Ai X Connector, a Mesa Pro e muito mais.",
    facts: "Sua licença",
    plan: { monthly: "Mensal", lifetime: "Vitalícia", trial: "Passe de teste" },
    rows: { plan: "Plano", until: "Válida até", forever: "Para sempre", accounts: "Contas MT4", login: "Entrar com" },
    accts: (n: number, list: string[], max: number) => (list.length ? `${list.join(", ")} (${n} de ${max})` : `nenhuma ainda (até ${max})`),
    steps: "Como começar",
    s1: `Entre em <b style="color:#fff">app.aixtradex.com</b> com este email. O site manda um código de acesso pra cá, sem senha.`,
    s2: (has: boolean, max: number) => (has ? "Confira as suas contas MT4 em <b style=\"color:#fff\">Licenças</b> (dá pra trocar por lá)." : `Cadastre as suas contas MT4 em <b style="color:#fff">Licenças</b> (até ${max}). É o número (ID) da conta no MT4.`),
    s3: "Baixe o robô e o Ai X Connector em <b style=\"color:#fff\">Downloads</b> e siga o <b style=\"color:#fff\">Guia</b> de instalação passo a passo.",
    btn: "Entrar no portal",
    note: "O código de acesso chega neste email em poucos segundos. Se não aparecer, olhe a caixa de spam ou promoções.",
  },
  en: {
    subject: "Welcome to Ai X TradeX - your access is ready",
    pre: "Your license is already active. Log in with your email and start using the tools.",
    eyebrow: "Access unlocked",
    title: (n: string) => (n ? `Welcome, ${n}!` : "Welcome to Ai X TradeX!"),
    intro:
      "Your account is ready and your license is already active. From now on you follow everything on the new portal, on your computer or phone: the Ai X PULSE RS robot, the Signal Room with an open scoreboard, the Ai X Connector, the Pro Desk and much more.",
    facts: "Your license",
    plan: { monthly: "Monthly", lifetime: "Lifetime", trial: "Trial pass" },
    rows: { plan: "Plan", until: "Valid until", forever: "Forever", accounts: "MT4 accounts", login: "Log in with" },
    accts: (n: number, list: string[], max: number) => (list.length ? `${list.join(", ")} (${n} of ${max})` : `none yet (up to ${max})`),
    steps: "How to start",
    s1: `Go to <b style="color:#fff">app.aixtradex.com</b> and log in with this email. The site sends an access code here, no password needed.`,
    s2: (has: boolean, max: number) => (has ? "Check your MT4 accounts under <b style=\"color:#fff\">Licenses</b> (you can swap them there)." : `Register your MT4 accounts under <b style="color:#fff">Licenses</b> (up to ${max}). It's the account number (ID) in MT4.`),
    s3: "Download the robot and the Ai X Connector under <b style=\"color:#fff\">Downloads</b> and follow the step-by-step installation <b style=\"color:#fff\">Guide</b>.",
    btn: "Go to the portal",
    note: "The access code reaches this email within seconds. If you don't see it, check your spam or promotions folder.",
  },
  es: {
    subject: "Bienvenido a Ai X TradeX - tu acceso está listo",
    pre: "Tu licencia ya está activa. Entra con tu email y empieza a usar las herramientas.",
    eyebrow: "Acceso liberado",
    title: (n: string) => (n ? `¡Bienvenido, ${n}!` : "¡Bienvenido a Ai X TradeX!"),
    intro:
      "Tu registro está listo y tu licencia ya está activa. Desde ahora sigues todo en el portal nuevo, en la computadora o el celular: el robot Ai X PULSE RS, la Sala de Señales con marcador abierto, el Ai X Connector, la Mesa Pro y mucho más.",
    facts: "Tu licencia",
    plan: { monthly: "Mensual", lifetime: "Vitalicia", trial: "Pase de prueba" },
    rows: { plan: "Plan", until: "Válida hasta", forever: "Para siempre", accounts: "Cuentas MT4", login: "Entrar con" },
    accts: (n: number, list: string[], max: number) => (list.length ? `${list.join(", ")} (${n} de ${max})` : `ninguna todavía (hasta ${max})`),
    steps: "Cómo empezar",
    s1: `Entra en <b style="color:#fff">app.aixtradex.com</b> con este email. El sitio envía un código de acceso aquí, sin contraseña.`,
    s2: (has: boolean, max: number) => (has ? "Revisa tus cuentas MT4 en <b style=\"color:#fff\">Licencias</b> (puedes cambiarlas ahí)." : `Registra tus cuentas MT4 en <b style="color:#fff">Licencias</b> (hasta ${max}). Es el número (ID) de la cuenta en MT4.`),
    s3: "Descarga el robot y el Ai X Connector en <b style=\"color:#fff\">Descargas</b> y sigue la <b style=\"color:#fff\">Guía</b> de instalación paso a paso.",
    btn: "Entrar al portal",
    note: "El código de acceso llega a este email en segundos. Si no aparece, revisa la carpeta de spam o promociones.",
  },
};

export function welcomeEmail(d: WelcomeData) {
  const w = W[d.lang];
  const first = d.greetFull ? (d.name ?? "").trim() : ((d.name ?? "").trim().split(/\s+/)[0] ?? "");
  const dateFmt = new Intl.DateTimeFormat(d.lang === "pt" ? "pt-BR" : d.lang === "es" ? "es-ES" : "en-US", { dateStyle: "long", timeZone: "UTC" });
  const loginUrl = `${SITE}/${d.lang}/login`;
  const html = brandEmail({
    lang: d.lang,
    preheader: w.pre,
    eyebrow: w.eyebrow,
    title: w.title(first),
    blocks: [
      { kind: "p", html: esc(w.intro) },
      {
        kind: "facts",
        title: w.facts,
        rows: [
          [w.rows.plan, w.plan[d.plan]],
          [w.rows.until, d.expiresAt ? dateFmt.format(d.expiresAt) : w.rows.forever],
          [w.rows.accounts, w.accts(d.accounts.length, d.accounts, d.maxAccounts)],
          [w.rows.login, d.email],
        ],
      },
      { kind: "steps", title: w.steps, items: [w.s1, w.s2(d.accounts.length > 0, d.maxAccounts), w.s3] },
      { kind: "button", href: loginUrl, label: w.btn },
      { kind: "note", html: esc(w.note) },
    ],
  });
  const text = [
    w.title(first),
    "",
    w.intro,
    "",
    `${w.rows.plan}: ${w.plan[d.plan]}`,
    `${w.rows.until}: ${d.expiresAt ? dateFmt.format(d.expiresAt) : w.rows.forever}`,
    `${w.rows.accounts}: ${w.accts(d.accounts.length, d.accounts, d.maxAccounts)}`,
    `${w.rows.login}: ${d.email}`,
    "",
    `${w.btn}: ${loginUrl}`,
    "",
    "Telegram @AlessonFelipe89 · support@aixtradex.com",
  ].join("\n");
  return { subject: w.subject, html, text };
}

// idioma pelo telefone/país do cadastro: Brasil/Portugal = pt, países de língua espanhola = es, o resto = en
export function langOf(phone: string | null | undefined, country: string | null | undefined): EmailLang {
  const p = phone ?? "";
  const c = (country ?? "").toLowerCase();
  if (p.startsWith("+55") || p.startsWith("+351") || /brasil|brazil|portugal/.test(c)) return "pt";
  if (/^\+(34|52|54|56|57|58|51|593|591|595|598|502|503|504|505|506|507|53|1809)/.test(p) || /spain|españa|mexico|méxico|argentina|chile|colombia|peru|perú|venezuela|ecuador|uruguay|paraguay|bolivia/.test(c)) return "es";
  return "en";
}
