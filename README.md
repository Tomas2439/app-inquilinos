# Registro de Alquileres

App personal para llevar el registro de propiedades en alquiler y generar facturas mensuales para inquilinos.

**Stack:** Vite + React (JS) · Supabase (Postgres)

---

## 1. Crear las tablas en Supabase

En el **SQL Editor** de tu proyecto de Supabase, ejecutá:

```sql
-- Tabla de propiedades
create table propiedades (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  inquilino   text not null default '',
  direccion   text not null default '',
  email       text,
  created_at  timestamptz not null default now()
);

-- Tabla de facturas
create table facturas (
  id            uuid primary key default gen_random_uuid(),
  propiedad_id  uuid not null references propiedades(id) on delete cascade,
  mes           int  not null,
  anio          int  not null,
  alquiler      numeric,
  montos        jsonb not null default '{}'::jsonb,
  arreglos_desc text,
  pagado        boolean not null default false,
  creada        timestamptz not null default now()
);

-- Índice útil para filtrar facturas por propiedad
create index on facturas(propiedad_id);
```

> **Nota sobre seguridad:** La app no usa autenticación. Si tu proyecto Supabase tiene Row Level Security (RLS) activado, tenés que agregar políticas que permitan acceso anónimo, o desactivar RLS en esas dos tablas para uso local.
>
> Ejemplo rápido para desarrollo (desactivar RLS):
> ```sql
> alter table propiedades disable row level security;
> alter table facturas     disable row level security;
> ```

---

## 2. Configurar las variables de entorno

```bash
cp .env.example .env
```

Abrí `.env` y completá con los valores de tu proyecto de Supabase
(los encontrás en **Project Settings → API**):

```
VITE_SUPABASE_URL=https://xxxxxxxxxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

---

## 3. Correr el proyecto

```bash
pnpm install   # solo la primera vez
pnpm dev
```

La app queda disponible en `http://localhost:5173`.

---

## Estructura relevante

```
src/
  App.jsx           # UI completa + lógica de datos
  supabaseClient.js # Inicialización del cliente de Supabase
.env.example        # Variables de entorno necesarias (sin valores reales)
```
