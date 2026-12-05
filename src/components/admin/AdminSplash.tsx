// ABERTURA DO APP "Ai X ADMIN" (2026-12-05, pedido do Alesson: "no mesmo nível ou superior ao app do cliente").
// Só dentro do app instalado (display-mode: standalone - regra no globals.css) e só no app do admin (html[data-admin-app]).
// Sequência (~2,8 s, só CSS - anima já no primeiro desenho, antes do JavaScript):
//  1. chão em grade dourada correndo em perspectiva + faíscas de ouro subindo;
//  2. o ícone chega em 25 pedaços girando em 3D e se monta;
//  3. um anel de ouro se desenha em volta (e dá um pulso);
//  4. "ADMIN" cai letra por letra em ouro com um brilho passando; "CENTRO DE COMANDO" aparece;
//  5. "Vendas · Robôs · Sinais · Visitas" ligam um a um, a barra de ouro enche e a tela abre como zoom.
const GRID = 5;
const PIECES = Array.from({ length: GRID * GRID }, (_, i) => {
  const r = Math.floor(i / GRID);
  const c = i % GRID;
  const a = ((i * 137.5) % 360) * (Math.PI / 180);
  const d = 120 + ((i * 61) % 110);
  return {
    r,
    c,
    x: Math.round(Math.cos(a) * d),
    y: Math.round(Math.sin(a) * d),
    rx: ((i * 97) % 300) - 150,
    ry: ((i * 53) % 300) - 150,
    delay: 80 + ((i * 29) % 11) * 38,
  };
});
const SPARKS = Array.from({ length: 16 }, (_, i) => ({ left: (i * 61) % 100, delay: (i * 173) % 1800, dur: 1600 + ((i * 97) % 1200), size: 2 + (i % 3) }));
const WORD = ["A", "D", "M", "I", "N"];
const CHECKS = ["Vendas", "Robôs", "Sinais", "Visitas"];
const ICON = "/app/admin-icon-512.png?v=4";

export function AdminSplash() {
  return (
    <div className="admin-splash" aria-hidden>
      <div className="admin-splash-floor" />
      {SPARKS.map((s, i) => (
        <span key={i} className="admin-splash-spark" style={{ left: `${s.left}%`, width: s.size, height: s.size, animationDelay: `${s.delay}ms`, animationDuration: `${s.dur}ms` }} />
      ))}
      <div className="admin-splash-stage">
        <span className="admin-splash-ring" />
        <div className="admin-splash-icon">
          {PIECES.map((p, i) => (
            <span
              key={i}
              className="admin-splash-piece"
              style={
                {
                  left: `${p.c * 20}%`,
                  top: `${p.r * 20}%`,
                  backgroundImage: `url(${ICON})`,
                  backgroundPosition: `${(p.c / (GRID - 1)) * 100}% ${(p.r / (GRID - 1)) * 100}%`,
                  "--x": `${p.x}px`,
                  "--y": `${p.y}px`,
                  "--rx": `${p.rx}deg`,
                  "--ry": `${p.ry}deg`,
                  animationDelay: `${p.delay}ms`,
                } as React.CSSProperties
              }
            />
          ))}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ICON} alt="" className="admin-splash-full" />
          <span className="admin-splash-shine" />
        </div>
      </div>
      <p className="admin-splash-brand">
        Ai <span>X</span> TradeX
      </p>
      <p className="admin-splash-word">
        {WORD.map((ch, i) => (
          <span key={i} style={{ animationDelay: `${1150 + i * 70}ms` }}>
            {ch}
          </span>
        ))}
      </p>
      <p className="admin-splash-tag">CENTRO DE COMANDO</p>
      <div className="admin-splash-checks">
        {CHECKS.map((c, i) => (
          <span key={c} style={{ animationDelay: `${1700 + i * 140}ms` }}>
            <i>✓</i>
            {c}
          </span>
        ))}
      </div>
      <span className="admin-splash-bar" />
    </div>
  );
}

// Marca o <html> como app do admin antes do primeiro desenho (no admin.aixtradex.com o login fica nas páginas do site,
// que trazem a abertura do app do cliente - lá ela some e entra esta).
export const ADMIN_APP_FLAG = `try{if(/^admin\\./i.test(location.hostname)||location.pathname.indexOf('/admin')===0)document.documentElement.setAttribute('data-admin-app','')}catch(e){}`;
