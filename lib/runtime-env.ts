import 'server-only';
import { PostgresDatabase } from './database';
import { AppError, type Bindings } from './service';

let database: PostgresDatabase | undefined;

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Environment variable ${name} is required.`);
  return value;
}

export function runtimeBindings(): Bindings {
  if (process.env.BANTUSIAP_MARKETPLACE_ENABLED !== 'true') {
    throw new AppError(503, 'Layanan akun sedang disiapkan. Rencana latihan bersama mentor dapat dibuka di /latihan.html.');
  }
  database ??= new PostgresDatabase(required('DATABASE_URL'));
  return {
    DB: database,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_EMAILS: process.env.ADMIN_EMAILS,
    APP_URL:
      process.env.APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://bantusiap.vercel.app',
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
    GOOGLE_AUTH_ENABLED: process.env.GOOGLE_AUTH_ENABLED,
    MIDTRANS_SERVER_KEY: process.env.MIDTRANS_SERVER_KEY,
    MIDTRANS_ENVIRONMENT: process.env.MIDTRANS_ENVIRONMENT || 'sandbox',
    MANUAL_PAYMENT_INSTRUCTIONS: process.env.MANUAL_PAYMENT_INSTRUCTIONS,
    PAYMENT_TEST_MODE: process.env.PAYMENT_TEST_MODE,
  };
}
