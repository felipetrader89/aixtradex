import { adminManifestResponse } from "@/lib/admin-manifest";

// App do ADMIN (2026-12-05): mora em admin.aixtradex.com (endereço só dele = app separado de verdade, com notificação própria).
// No app.aixtradex.com o app do cliente cobre o site todo e o Chrome dizia "já instalado". Conteúdo em src/lib/admin-manifest.ts.
export function GET(req: Request) {
  return adminManifestResponse(req.headers.get("host") ?? "");
}
