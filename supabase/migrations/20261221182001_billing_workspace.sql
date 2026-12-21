create schema if not exists billing_private;
revoke all on schema billing_private from public, anon;
grant usage on schema billing_private to authenticated;

create table public.business_profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 150),
  gstin text not null default '',
  state text not null check (state ~ '^[0-9]{2}$'),
  address text not null default '',
  phone text not null default '',
  email text not null default '',
  check (gstin = '' or (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' and left(gstin, 2) = state))
);

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('customer', 'supplier')),
  name text not null check (length(trim(name)) between 1 and 150),
  phone text not null default '',
  email text not null default '',
  gstin text not null default '',
  state text not null check (state ~ '^[0-9]{2}$'),
  address text not null default '',
  opening numeric(14,2) not null default 0 check (opening <> 'NaN'),
  due_date date,
  created_at timestamptz not null default now(),
  unique (user_id, id),
  check (gstin = '' or (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' and left(gstin, 2) = state))
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 150),
  hsn text not null default '',
  unit text not null default 'NOS',
  price numeric(12,2) not null check (price >= 0 and price <> 'NaN'),
  rate numeric(5,2) not null check (rate between 0 and 100),
  stock numeric(12,3) not null default 0 check (stock >= 0 and stock <> 'NaN')
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  party_id uuid,
  direction text not null check (direction in ('gave', 'got')),
  amount numeric(14,2) not null check (amount > 0 and amount <> 'NaN'),
  date date not null,
  note text not null default '',
  method text not null,
  foreign key (user_id, party_id) references public.parties (user_id, id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 150),
  category text not null,
  date date not null,
  amount numeric(14,2) not null check (amount > 0 and amount <> 'NaN'),
  method text not null
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 150),
  role text not null,
  phone text not null default '',
  email text not null default ''
);

create table public.documents (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  party_id uuid not null,
  kind text not null check (kind in ('sale', 'purchase', 'challan', 'proforma', 'quote')),
  number text not null check (length(number) <= 16),
  financial_year smallint not null,
  serial integer not null check (serial between 1 and 99999),
  date date not null,
  due_date date,
  place text not null check (place ~ '^[0-9]{2}$'),
  notes text not null default '',
  reference text not null default '',
  interstate boolean not null,
  reverse_charge boolean not null,
  seller jsonb not null,
  buyer jsonb not null,
  lines jsonb not null,
  totals jsonb not null,
  foreign key (user_id, party_id) references public.parties (user_id, id),
  unique (user_id, kind, number),
  unique (user_id, kind, financial_year, serial)
);

create unique index unique_purchase_reference
  on public.documents (user_id, party_id, financial_year, lower(reference)) where kind = 'purchase' and reference <> '';
create index ledger_entries_owner_party_date on public.ledger_entries (user_id, party_id, date);
create index documents_owner_party_date on public.documents (user_id, party_id, date);

do $$
declare table_name text;
begin
  foreach table_name in array array['business_profiles', 'parties', 'items', 'ledger_entries', 'expenses', 'staff', 'documents'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select on public.%I to authenticated', table_name);
    execute format('create policy owner_read on public.%I for select to authenticated using ((select auth.uid()) = user_id)', table_name);
    if table_name <> 'documents' then
      execute format('grant insert, update on public.%I to authenticated', table_name);
      execute format('create policy owner_insert on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', table_name);
      execute format('create policy owner_update on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', table_name);
    end if;
    if table_name = any(array['items', 'staff']) then
      execute format('grant delete on public.%I to authenticated', table_name);
      execute format('create policy owner_delete on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', table_name);
    end if;
  end loop;
end $$;

create function billing_private.save_billing_document(p_document jsonb)
returns public.documents
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  doc_id uuid := (p_document->>'id')::uuid;
  contact_id uuid := (p_document->>'party_id')::uuid;
  doc_date date := (p_document->>'date')::date;
  due_date_value date := (p_document->>'due_date')::date;
  doc_kind text := p_document->>'kind';
  doc_place text := p_document->>'place';
  doc_reference text := trim(coalesce(p_document->>'reference', ''));
  forced_interstate boolean := coalesce((p_document->>'interstate')::boolean, false);
  reverse_tax boolean := coalesce((p_document->>'reverse_charge')::boolean, false);
  goods jsonb := p_document->'lines';
  business public.business_profiles;
  contact public.parties;
  saved public.documents;
  seller jsonb;
  buyer jsonb;
  doc_year integer;
  doc_serial integer;
  doc_prefix text;
  doc_number text;
  item jsonb;
  item_id uuid;
  quantity numeric;
  price numeric;
  discount_rate numeric;
  tax_rate numeric;
  treatment text;
  gross numeric;
  discount_value numeric;
  base numeric;
  cgst numeric;
  sgst numeric;
  utgst numeric;
  igst numeric;
  line_total numeric;
  interstate_tax boolean;
  utgst_supply boolean;
  priced jsonb := '[]'::jsonb;
  totals jsonb;
begin
  if owner_id is null then raise exception 'Sign in to create a document'; end if;
  if doc_kind is null or doc_kind not in ('sale', 'purchase', 'challan', 'proforma', 'quote') then
    raise exception 'Select a valid document type';
  end if;
  if doc_id is null or doc_date is null or doc_date not between date '2000-04-01' and date '2099-12-31'
      or doc_place is null or doc_place !~ '^[0-9]{2}$' or (due_date_value is not null and due_date_value < doc_date)
      or (doc_kind = 'purchase' and doc_reference = '') then
    raise exception 'Check the document date, place of supply and supplier bill number';
  end if;
  if jsonb_typeof(goods) is distinct from 'array' or jsonb_array_length(goods) not between 1 and 100 then
    raise exception 'Add between 1 and 100 line items';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
  select * into saved from public.documents where id = doc_id and user_id = owner_id;
  if found then return saved; end if;

  select * into business from public.business_profiles where user_id = owner_id;
  if not found then raise exception 'Save your business profile first'; end if;
  select * into contact from public.parties where id = contact_id and user_id = owner_id;
  if not found or contact.kind <> (case when doc_kind = 'purchase' then 'supplier' else 'customer' end) then
    raise exception 'Select a matching party from your workspace';
  end if;

  seller := to_jsonb(business) - 'user_id';
  buyer := jsonb_build_object('name', contact.name, 'state', contact.state, 'gstin', contact.gstin,
    'address', contact.address, 'phone', contact.phone, 'email', contact.email);
  if doc_kind = 'purchase' then
    seller := buyer;
    buyer := to_jsonb(business) - 'user_id';
  end if;
  interstate_tax := forced_interstate or (seller->>'state') <> doc_place;
  utgst_supply := doc_place in ('04', '26', '31', '35', '38');

  for item in select value from jsonb_array_elements(goods) loop
    item_id := (item->>'itemId')::uuid;
    quantity := (item->>'qty')::numeric;
    price := (item->>'price')::numeric;
    discount_rate := (item->>'discount')::numeric;
    tax_rate := (item->>'rate')::numeric;
    treatment := item->>'treatment';
    if coalesce(length(trim(item->>'name')), 0) not between 1 and 150
      or coalesce(length(trim(item->>'unit')), 0) not between 1 and 16
      or quantity is null or quantity not between 0.001 and 999999999 or quantity <> round(quantity, 3)
      or price is null or price not between 0 and 999999999 or price <> round(price, 2)
      or discount_rate is null or discount_rate not between 0 and 100 or discount_rate <> round(discount_rate, 2)
      or tax_rate is null or tax_rate not between 0 and 100 or tax_rate <> round(tax_rate, 2)
      or treatment is null or treatment not in ('taxable', 'zero', 'nil', 'exempt', 'non')
      or (treatment = 'taxable' and tax_rate = 0)
      or (item_id is not null and not exists (select 1 from public.items where id = item_id and user_id = owner_id)) then
      raise exception 'Check line quantities, amounts and tax rates';
    end if;
    if treatment <> 'taxable' then tax_rate := 0; end if;
    if doc_kind = 'sale' and treatment in ('taxable', 'zero') and
       (seller->>'gstin' = '' or trim(seller->>'address') = '' or coalesce(length(trim(item->>'hsn')), 0) = 0) then
      raise exception 'Add your GSTIN, business address and an HSN/SAC for every taxable sales line';
    end if;
    gross := round(quantity * price, 2);
    discount_value := round(gross * discount_rate / 100, 2);
    base := gross - discount_value;
    igst := case when interstate_tax then round(base * tax_rate / 100, 2) else 0 end;
    cgst := case when interstate_tax then 0 else round(base * tax_rate / 200, 2) end;
    sgst := case when utgst_supply then 0 else cgst end;
    utgst := case when utgst_supply then cgst else 0 end;
    line_total := case when reverse_tax then base else base + igst + cgst + sgst + utgst end;
    priced := priced || jsonb_build_array(jsonb_build_object(
      'itemId', item_id, 'name', trim(item->>'name'), 'hsn', coalesce(item->>'hsn', ''), 'unit', trim(item->>'unit'),
      'qty', quantity, 'price', price, 'discount', discount_rate, 'rate', tax_rate, 'treatment', treatment,
      'gross', gross, 'discountValue', discount_value, 'taxable', base,
      'igst', igst, 'cgst', cgst, 'sgst', sgst, 'utgst', utgst, 'total', line_total));
  end loop;

  select jsonb_object_agg(key, amount) into totals from (
    select key, sum((line->>key)::numeric) as amount
    from jsonb_array_elements(priced) line
    cross join unnest(array['gross', 'discountValue', 'taxable', 'igst', 'cgst', 'sgst', 'utgst', 'total']) key
    group by key
  ) amounts;
  if (totals->>'gross')::numeric > 999999999999.99 then
    raise exception 'Keep the document subtotal below INR 1000000000000';
  end if;
  doc_year := extract(year from doc_date) - case when extract(month from doc_date) < 4 then 1 else 0 end;
  select coalesce(max(serial), 0) + 1 into doc_serial from public.documents
    where user_id = owner_id and kind = doc_kind and financial_year = doc_year;
  if doc_serial > 99999 then raise exception 'This financial year document series is full'; end if;
  doc_prefix := case doc_kind when 'sale' then 'INV' when 'purchase' then 'PUR' when 'challan' then 'DC' when 'proforma' then 'PI' else 'QT' end;
  doc_number := doc_prefix || '-' || right(doc_year::text, 2) || '-' || lpad(doc_serial::text, 5, '0');

  insert into public.documents (id, user_id, party_id, kind, number, financial_year, serial, date, due_date, place, notes, reference,
    interstate, reverse_charge, seller, buyer, lines, totals)
  values (doc_id, owner_id, contact_id, doc_kind, doc_number, doc_year, doc_serial, doc_date, due_date_value, doc_place,
    coalesce(p_document->>'notes', ''), doc_reference, forced_interstate, reverse_tax, seller, buyer, priced, totals)
  returning * into saved;
  return saved;
end;
$$;

revoke all on function billing_private.save_billing_document(jsonb) from public, anon, authenticated;
grant execute on function billing_private.save_billing_document(jsonb) to authenticated;

create function public.save_billing_document(p_document jsonb)
returns public.documents
language sql
security invoker
set search_path = ''
as $$
  select billing_private.save_billing_document(p_document);
$$;

revoke all on function public.save_billing_document(jsonb) from public, anon, authenticated;
grant execute on function public.save_billing_document(jsonb) to authenticated;
