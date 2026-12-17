-- 2026-12-17: comprovante de pagamento (pedido antigo registrado à mão no admin: foto ou PDF guardados no banco)
CREATE TABLE IF NOT EXISTS "order_receipts" (
  "order_id" uuid PRIMARY KEY REFERENCES "orders"("id") ON DELETE cascade,
  "name" text NOT NULL,
  "mime" text NOT NULL,
  "size" integer NOT NULL,
  "data_base64" text NOT NULL,
  "by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
