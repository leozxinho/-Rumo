// Aplica as migrations do Drizzle (pasta drizzle/) antes do build de produção na Vercel,
// para o banco nunca ficar atrás do código. Fora da produção da Vercel não faz nada,
// a menos que MIGRATE_ON_BUILD=1 (útil para testar localmente).
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";

const enabled = process.env.VERCEL_ENV === "production" || process.env.MIGRATE_ON_BUILD === "1";
if (!enabled) {
  console.log("[migrate] pulado (só roda no build de produção da Vercel)");
  process.exit(0);
}

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.error("[migrate] DATABASE_URL_UNPOOLED/DATABASE_URL não definida: configure as variáveis do ambiente.");
  process.exit(1);
}

const pool = new Pool({ connectionString: url });
try {
  const started = Date.now();
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  console.log(`[migrate] migrations em dia (${Date.now() - started} ms)`);
} catch (err) {
  console.error("[migrate] falhou:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
