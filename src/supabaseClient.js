import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    "⚠️  Faltan las variables de entorno VITE_SUPABASE_URL y/o VITE_SUPABASE_ANON_KEY.\n" +
    "   Copiá .env.example a .env y completalas con tus credenciales de Supabase."
  );
}

// Usamos placeholders para que createClient no tire error al arrancar sin .env.
// Todas las llamadas a la DB van a fallar, pero la UI va a renderizar igual.
export const supabase = createClient(
  supabaseUrl  || "https://placeholder.supabase.co",
  supabaseAnonKey || "placeholder-anon-key"
);
