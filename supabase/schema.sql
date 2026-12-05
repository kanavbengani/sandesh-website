-- Nina's Mishti Corner: database schema for Supabase.
-- Run this once in the Supabase SQL editor (Dashboard → SQL Editor → New query).
-- It is safe to re-run: tables are created if missing and the seed upserts.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Live availability, stock and price for each menu item. The item's name,
-- description and photo live in js/menu-data.js; product_id matches its id.
create table if not exists public.inventory (
  product_id  text primary key,
  name        text not null,
  unit        text not null,              -- 'piece', 'shot', '250 g', ...
  price       integer not null check (price > 0),
  available   boolean not null default true,
  stock       integer check (stock >= 0), -- null = made to order (no limit)
  updated_at  timestamptz not null default now()
);

create table if not exists public.orders (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  customer_name   text not null,
  phone           text not null,
  fulfilment      text not null check (fulfilment in ('delivery', 'pickup')),
  address         text,
  preferred_date  date not null,
  preferred_time  text,
  payment_method  text,
  notes           text,
  items           jsonb not null,          -- [{product_id, name, qty, price, choices?}]
  subtotal        integer not null,
  status          text not null default 'new'
                  check (status in ('new', 'confirmed', 'ready', 'delivered', 'cancelled'))
);
create index if not exists orders_created_at_idx on public.orders (created_at desc);

-- Email addresses allowed to use the admin page.
create table if not exists public.admins (
  email text primary key
);

-- ---------------------------------------------------------------------------
-- Security (Row Level Security)
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

alter table public.inventory enable row level security;
alter table public.orders    enable row level security;
alter table public.admins    enable row level security;  -- no policies: not readable via the API

-- Grant only what the site needs (Supabase grants everything by default).
revoke all on public.inventory, public.orders, public.admins from anon, authenticated;
grant select on public.inventory to anon, authenticated;
grant update (available, stock, price) on public.inventory to authenticated;
grant select, update (status) on public.orders to authenticated;

-- Anyone can read the menu's live stock.
drop policy if exists "inventory is public" on public.inventory;
create policy "inventory is public" on public.inventory
  for select to anon, authenticated using (true);

-- Only admins can change stock/prices.
drop policy if exists "admins update inventory" on public.inventory;
create policy "admins update inventory" on public.inventory
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Only admins can see and update orders. Customers create orders through
-- place_order() below, never by writing to the table directly.
drop policy if exists "admins read orders" on public.orders;
create policy "admins read orders" on public.orders
  for select to authenticated using (public.is_admin());

drop policy if exists "admins update orders" on public.orders;
create policy "admins update orders" on public.orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Restore stock when an admin cancels an order (and take it again if they
-- un-cancel it).
create or replace function public.restock_on_cancel()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  line jsonb;
  sign integer;
begin
  if new.status = old.status then return new; end if;
  if new.status = 'cancelled' then sign := 1;
  elsif old.status = 'cancelled' then sign := -1;
  else return new;
  end if;
  for line in select * from jsonb_array_elements(new.items) loop
    update public.inventory
       set stock = greatest(0, stock + sign * (line ->> 'qty')::int), updated_at = now()
     where product_id = line ->> 'product_id' and stock is not null;
  end loop;
  return new;
end;
$$;

drop trigger if exists orders_restock on public.orders;
create trigger orders_restock after update of status on public.orders
  for each row execute function public.restock_on_cancel();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;

drop trigger if exists inventory_touch on public.inventory;
create trigger inventory_touch before update on public.inventory
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- place_order(): validates an order, checks and reserves stock, computes the
-- total from the database prices (never trusting the browser), and saves it.
-- Returns the new order id.
-- ---------------------------------------------------------------------------
create or replace function public.place_order(p_order jsonb)
returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare
  min_pieces constant int := 6;
  v_items    jsonb := '[]'::jsonb;
  v_subtotal int := 0;
  v_pieces   int := 0;
  v_id       bigint;
  line       jsonb;
  inv        public.inventory%rowtype;
  qty        int;
  phone_digits text := regexp_replace(coalesce(p_order ->> 'phone', ''), '\D', '', 'g');
begin
  -- Basic checks on the customer's details.
  if length(trim(coalesce(p_order ->> 'customer_name', ''))) not between 1 and 80 then
    raise exception 'Please enter your name.';
  end if;
  if length(phone_digits) not between 10 and 13 then
    raise exception 'Please enter a valid phone number.';
  end if;
  if coalesce(p_order ->> 'fulfilment', '') not in ('delivery', 'pickup') then
    raise exception 'Please choose delivery or pickup.';
  end if;
  if p_order ->> 'fulfilment' = 'delivery' and length(trim(coalesce(p_order ->> 'address', ''))) < 8 then
    raise exception 'Please enter your delivery address.';
  end if;
  if (p_order ->> 'preferred_date')::date < (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Please choose a date that is not in the past.';
  end if;
  if jsonb_typeof(p_order -> 'items') <> 'array'
     or jsonb_array_length(p_order -> 'items') = 0
     or jsonb_array_length(p_order -> 'items') > 40 then
    raise exception 'Your cart is empty.';
  end if;

  -- Each line: lock the inventory row, check availability and stock.
  for line in select * from jsonb_array_elements(p_order -> 'items') loop
    qty := (line ->> 'qty')::int;
    if qty is null or qty < 1 or qty > 200 then
      raise exception 'Invalid quantity.';
    end if;
    if line ? 'choices' and (jsonb_typeof(line -> 'choices') <> 'array'
                             or jsonb_array_length(line -> 'choices') > 10) then
      raise exception 'Invalid platter selection.';
    end if;

    select * into inv from public.inventory
     where product_id = line ->> 'product_id' for update;

    if not found then
      raise exception 'An item in your cart is no longer on the menu. Please refresh the page.';
    end if;
    if not inv.available then
      raise exception '% is not available right now. Please remove it from your cart.', inv.name;
    end if;
    if inv.stock is not null and inv.stock < qty then
      raise exception 'Sorry, only % % left. Please update your cart.', inv.stock, inv.name;
    end if;

    if inv.stock is not null then
      update public.inventory set stock = stock - qty where product_id = inv.product_id;
    end if;

    if inv.unit in ('piece', 'shot') then v_pieces := v_pieces + qty; end if;
    v_subtotal := v_subtotal + inv.price * qty;
    v_items := v_items || jsonb_build_object(
      'product_id', inv.product_id, 'name', inv.name, 'qty', qty, 'price', inv.price,
      'choices', coalesce(line -> 'choices', 'null'::jsonb)
    );
  end loop;

  if v_pieces > 0 and v_pieces < min_pieces then
    raise exception 'The minimum order is % pieces.', min_pieces;
  end if;

  insert into public.orders
    (customer_name, phone, fulfilment, address, preferred_date, preferred_time,
     payment_method, notes, items, subtotal)
  values (
    trim(p_order ->> 'customer_name'),
    trim(p_order ->> 'phone'),
    p_order ->> 'fulfilment',
    left(nullif(trim(coalesce(p_order ->> 'address', '')), ''), 400),
    (p_order ->> 'preferred_date')::date,
    left(p_order ->> 'preferred_time', 40),
    left(p_order ->> 'payment_method', 20),
    left(nullif(trim(coalesce(p_order ->> 'notes', '')), ''), 500),
    v_items,
    v_subtotal
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.place_order(jsonb) from public;
grant execute on function public.place_order(jsonb) to anon, authenticated;
revoke all on function public.restock_on_cancel() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Seed: one row per menu item (keep in sync with js/menu-data.js).
-- Re-running only fills in missing items; it won't overwrite stock you've set.
-- ---------------------------------------------------------------------------
insert into public.inventory (product_id, name, unit, price, available) values
  ('orange',                    'Orange Sandesh',               'piece',         40,  true),
  ('choco-nutella',             'Choco Nutella Sandesh',        'piece',         45,  true),
  ('choco-vanilla',             'Choco Vanilla Sandesh',        'piece',         40,  true),
  ('kesar',                     'Kesar Sandesh',                'piece',         45,  true),
  ('pineapple-slice',           'Pineapple Slice Sandesh',      'piece',         40,  true),
  ('paan',                      'Paan Sandesh',                 'piece',         45,  true),
  ('mocha',                     'Mocha Sandesh',                'piece',         40,  true),
  ('pinwheel',                  'Pinwheel Sandesh',             'piece',         45,  true),
  ('rose-almond',               'Rose Almond Sandesh',          'piece',         50,  true),
  ('kesar-almond',              'Kesar Almond Sandesh',         'piece',         55,  true),
  ('nolen-gud',                 'Kolkata''s Nolen Gud Sandesh', 'piece',         50,  true),
  ('tricolour',                 'Tricolour Sandesh',            'piece',         50,  true),
  ('apple-sweet-lime',          'Apple Sweet Lime Sandesh',     'piece',         50,  true),
  ('almond-praline-fruit',      'Almond Praline Fruit Sandesh', 'piece',         50,  true),
  ('thandai',                   'Thandai Sandesh',              'piece',         50,  true),
  ('blueberry-cheesecake',      'Blueberry Cottage Cheesecake', '250 g',         325, true),
  ('lemon-cheesecake',          'Lemon Cottage Cheesecake',     '250 g',         325, true),
  ('salted-caramel-cheesecake', 'Salted Caramel Cheesecake',    '250 g',         325, true),
  ('mango-cheesecake',          'Mango Cheesecake',             '250 g',         325, true),
  ('strawberry-cheesecake',     'Strawberry Cheesecake',        '250 g',         325, true),
  ('mango',                     'Mango Sandesh',                'piece',         60,  false),
  ('litchi',                    'Litchi Sandesh',               'piece',         60,  false),
  ('strawberry-shot',           'Strawberry Sandesh Shot',      'shot',          65,  true),
  ('platter',                   'Sandesh Platter',              'platter of 10', 600, true),
  ('baked-pineapple',           'Baked Pineapple Sandesh',      '250 g',         325, true),
  ('kalakand-rabri',            'Kalakand Rabri',               '250 g',         300, true),
  ('mini-cakes',                'Mini Sandesh Cake',            '150 g',         200, true),
  ('shots',                     'Sandesh Shot',                 'shot',          65,  true)
on conflict (product_id) do nothing;

-- ---------------------------------------------------------------------------
-- Finally: allow the owner's email to use the admin page. Change the address
-- below, then create the same user under Authentication → Users.
-- ---------------------------------------------------------------------------
-- insert into public.admins (email) values ('owner@example.com') on conflict do nothing;
