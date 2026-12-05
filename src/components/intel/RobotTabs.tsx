import NextLink from "next/link";
import { TileBody, tileClass } from "@/components/ui/Tiles";

// Abas da conta MT4: Configurar robô | Ai X Intelligence.
export function RobotTabs({ base, active, labels }: { base: string; active: "config" | "intel"; labels: { config: string; intel: string } }) {
  return (
    <nav className="grid max-w-md grid-cols-2 gap-1.5" aria-label={labels.config}>
      <NextLink href={base} className={tileClass(active === "config")} aria-current={active === "config" ? "page" : undefined}>
        <TileBody icon="⚙️" label={labels.config} />
      </NextLink>
      <NextLink href={`${base}/intelligence`} className={tileClass(active === "intel")} aria-current={active === "intel" ? "page" : undefined}>
        <TileBody icon="🧠" label={labels.intel} />
      </NextLink>
    </nav>
  );
}
