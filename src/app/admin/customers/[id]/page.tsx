import { redirect } from "next/navigation";

// 16/12: a ficha do cliente agora abre numa janela com abas na lista de Clientes (?ficha=<id>); os links antigos continuam valendo.
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; tab?: string }> };

export default async function AdminCustomer({ params, searchParams }: Props) {
  const [{ id }, { msg, tab }] = await Promise.all([params, searchParams]);
  const qs = new URLSearchParams({ ficha: id });
  if (tab) qs.set("tab", tab);
  if (msg) qs.set("msg", msg);
  redirect(`/admin/customers?${qs.toString()}`);
}
