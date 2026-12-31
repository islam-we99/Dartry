-- ============================================================
-- دفترك (Daftarak) — schema for Supabase
-- Run this file once in the Supabase SQL Editor.
-- Every row belongs to one user (user_id = auth.uid()),
-- and RLS makes sure a user can only see and change their own rows.
-- ============================================================

-- ---------- Tables ----------

-- One row per registered user (owner of the books).
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  business_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Suppliers (الموردين)
create table if not exists public.suppliers (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  phone text not null default '',
  opening_balance_piasters bigint not null default 0,
  notes text not null default '',
  archived boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  history jsonb not null default '[]'::jsonb,
  unique (id, user_id)
);

-- Products (الأصناف)
create table if not exists public.products (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  category text not null default '',
  brand text not null default '',
  notes text not null default '',
  sale_price_mode text check (sale_price_mode in ('fixed', 'percent')),
  sale_price_piasters bigint,
  sale_price_percent numeric,
  archived boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  history jsonb not null default '[]'::jsonb,
  unique (id, user_id)
);

-- Purchase invoices (فواتير الشراء)
-- items and history are stored as JSON because they are always read as a whole.
create table if not exists public.invoices (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  supplier_id text not null,
  supplier_name_snapshot text not null default '',
  date date not null,
  supplier_invoice_number text not null default '',
  items jsonb not null default '[]'::jsonb,
  items_total_piasters bigint not null default 0,
  discount_mode text not null default 'amount' check (discount_mode in ('amount', 'percent')),
  discount_value numeric not null default 0,
  discount_piasters bigint not null default 0,
  tax_enabled boolean not null default false,
  tax_mode text not null default 'amount' check (tax_mode in ('amount', 'percent')),
  tax_value numeric not null default 0,
  tax_piasters bigint not null default 0,
  total_piasters bigint not null default 0,
  shipping_reference_piasters bigint not null default 0,
  amount_paid_piasters bigint not null default 0,
  photo_url text,
  notes text not null default '',
  status text not null default 'active' check (status in ('active', 'cancelled')),
  cancelled_at timestamptz,
  cancel_reason text not null default '',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  history jsonb not null default '[]'::jsonb,
  constraint invoices_supplier_fk foreign key (supplier_id, user_id)
    references public.suppliers (id, user_id) on delete restrict
);

-- Supplier payments (الدفعات). Invoice payments are removed with their invoice.
create table if not exists public.payments (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  supplier_id text not null,
  invoice_id text references public.invoices (id) on delete cascade,
  date date not null,
  amount_piasters bigint not null default 0,
  source text not null default 'manual' check (source in ('invoice', 'manual')),
  notes text not null default '',
  cancelled boolean not null default false,
  cancelled_at timestamptz,
  cancel_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  history jsonb not null default '[]'::jsonb,
  constraint payments_supplier_fk foreign key (supplier_id, user_id)
    references public.suppliers (id, user_id) on delete restrict
);

-- Supplier credits / returns (الخصومات)
create table if not exists public.credits (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  supplier_id text not null,
  date date not null,
  amount_piasters bigint not null default 0,
  reason text not null default '',
  product_id text references public.products (id) on delete set null,
  product_name_snapshot text not null default '',
  quantity numeric,
  unit_cost_piasters bigint,
  cancelled boolean not null default false,
  cancelled_at timestamptz,
  cancel_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  history jsonb not null default '[]'::jsonb,
  constraint credits_supplier_fk foreign key (supplier_id, user_id)
    references public.suppliers (id, user_id) on delete restrict
);

-- ---------- Indexes ----------

create index if not exists suppliers_user_idx on public.suppliers (user_id);
create index if not exists products_user_idx on public.products (user_id);
create index if not exists invoices_user_idx on public.invoices (user_id);
create index if not exists invoices_supplier_idx on public.invoices (supplier_id);
create index if not exists payments_user_idx on public.payments (user_id);
create index if not exists payments_supplier_idx on public.payments (supplier_id);
create index if not exists payments_invoice_idx on public.payments (invoice_id);
create index if not exists credits_user_idx on public.credits (user_id);
create index if not exists credits_supplier_idx on public.credits (supplier_id);

-- ---------- Row Level Security ----------

alter table public.profiles enable row level security;
alter table public.suppliers enable row level security;
alter table public.products enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.credits enable row level security;

-- No anonymous access at all.
revoke all on public.profiles, public.suppliers, public.products,
  public.invoices, public.payments, public.credits from anon;

grant select, insert, update, delete on public.profiles, public.suppliers,
  public.products, public.invoices, public.payments, public.credits to authenticated;

-- profiles: a user can only touch their own profile row.
drop policy if exists "profiles own" on public.profiles;
create policy "profiles own" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Every other table: a user can only see and change rows where user_id = their id.
do $$
declare
  t text;
begin
  foreach t in array array['suppliers', 'products', 'invoices', 'payments', 'credits']
  loop
    execute format('drop policy if exists "%I own" on public.%I', t, t);
    execute format(
      'create policy "%I own" on public.%I for all to authenticated ' ||
      'using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t, t
    );
  end loop;
end $$;

-- ---------- Invoice photos (Supabase Storage) ----------
-- Private bucket. Files are stored under "<user_id>/<file name>".

insert into storage.buckets (id, name, public)
values ('invoice-photos', 'invoice-photos', false)
on conflict (id) do nothing;

drop policy if exists "invoice photos: own folder read" on storage.objects;
create policy "invoice photos: own folder read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'invoice-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "invoice photos: own folder insert" on storage.objects;
create policy "invoice photos: own folder insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'invoice-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "invoice photos: own folder update" on storage.objects;
create policy "invoice photos: own folder update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'invoice-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'invoice-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "invoice photos: own folder delete" on storage.objects;
create policy "invoice photos: own folder delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'invoice-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
