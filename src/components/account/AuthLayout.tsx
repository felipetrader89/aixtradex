import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

// 16/12: Login e Pedido de acesso na largura da página (antes um cartão estreito no meio da tela, parecia versão de celular).
// Computador: o que o painel entrega à esquerda e o formulário à direita. Celular: formulário primeiro.
export async function AuthLayout({ locale, children }: { locale: string; children: React.ReactNode }) {
  const t = await getTranslations({ locale, namespace: "Auth.aside" });
  const items = t.raw("items") as string[];
  return (
    <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
      <div className="order-2 lg:order-1">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">{t("eyebrow")}</p>
        <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight text-chrome sm:text-4xl">{t("title")}</h2>
        <ul className="mt-6 grid gap-3">
          {items.map((it) => (
            <li key={it} className="flex items-start gap-3 text-sm text-brand-ink sm:text-base">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-accent/15 text-[11px] font-bold text-brand-accent">✓</span>
              {it}
            </li>
          ))}
        </ul>
        <p className="mt-8 text-sm text-brand-ink-dim">
          {t("noAccount")}{" "}
          <Link href="/trial" className="font-semibold text-brand-accent hover:underline">
            {t("trial")} →
          </Link>
        </p>
      </div>
      <div className="order-1 lg:order-2">{children}</div>
    </div>
  );
}
