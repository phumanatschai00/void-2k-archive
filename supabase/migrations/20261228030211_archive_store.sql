-- The API can read only a change counter. Only the store Edge Function
-- has access to private records or can commit a transaction.
create schema if not exists archive;
revoke all on schema archive from public, anon, authenticated;
grant usage on schema archive to service_role;

create table archive.catalog (
  singleton boolean primary key default true check(singleton),
  products jsonb not null default '[]',
  promotions jsonb not null default '[]'
);
create table archive.owners (email text primary key check (email=lower(email)));
create table archive.members (
  id text primary key,
  account uuid unique,
  profile jsonb,
  created_at timestamptz not null default now()
);
create unique index archive_member_email on archive.members(lower(profile->>'email')) where profile is not null;
create table archive.receipts (
  id text primary key,
  member_id text not null references archive.members(id),
  body jsonb not null,
  created_at timestamptz not null default now()
);
create index archive_member_receipts on archive.receipts(member_id,created_at desc);
alter table archive.catalog enable row level security;
alter table archive.owners enable row level security;
alter table archive.members enable row level security;
alter table archive.receipts enable row level security;
grant select,update on archive.catalog to service_role;
grant select on archive.owners to service_role;
grant select,insert,update on archive.members to service_role;
grant select,insert on archive.receipts to service_role;

create table public.archive_revision(
  singleton boolean primary key default true check(singleton),
  revision bigint not null default 1
);
alter table public.archive_revision enable row level security;
revoke all on public.archive_revision from public, anon, authenticated;
grant select on public.archive_revision to anon, authenticated;
grant select,update on public.archive_revision to service_role;
create policy read_change_counter on public.archive_revision for select to anon, authenticated using (true);
insert into public.archive_revision default values;
alter publication supabase_realtime add table public.archive_revision;

-- A single statement gives one MVCC snapshot even during concurrent orders.
create function public.archive_read(p_account uuid, p_email text)
returns jsonb language sql stable security invoker set search_path='' as $$
  with mine as (
    select * from archive.members
    where account=p_account or (account is null and lower(profile->>'email')=p_email)
    order by account nulls last limit 1
  ), access as (
    select coalesce((select (profile->>'active')::boolean and profile->>'role'='Admin' from mine),false) as admin
  )
  select jsonb_build_object(
    'revision',r.revision,'products',c.products,'promotions',c.promotions,
    'id',(select id from mine),'linked',(select account is not null from mine),
    'owner',exists(select from archive.owners where email=p_email),
    'users',coalesce((select jsonb_agg(profile order by created_at,id) from archive.members
      where profile is not null and (a.admin or id=(select id from mine))),'[]'::jsonb),
    'orders',coalesce((select jsonb_agg(body order by created_at desc,id) from archive.receipts
      where a.admin or member_id=(select id from mine)),'[]'::jsonb)
  )
  from archive.catalog c cross join public.archive_revision r cross join access a
$$;

-- Optimistic concurrency. A competing sale must re-read and re-quote.
-- All writes below roll back together on any failure, including duplicate IDs.
create function public.archive_commit(p_revision bigint,p_changes jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare u jsonb; receipt jsonb;
begin
  update public.archive_revision set revision=revision+1 where revision=p_revision;
  if not found then return false; end if;
  if p_changes ? 'products' then
    update archive.catalog set products=p_changes->'products',promotions=p_changes->'promotions';
  end if;
  for u in select jsonb_array_elements(p_changes->'users') loop
    insert into archive.members(id,profile) values (u->>'id',u)
      on conflict (id) do update set profile=excluded.profile;
  end loop;
  if p_changes ? 'link' then
    update archive.members set account=(p_changes->>'account')::uuid
      where id=p_changes->>'link' and account is null;
    if not found then raise exception 'Already linked'; end if;
  end if;
  -- A tombstone keeps existing sessions from recreating deleted accounts.
  if p_changes ? 'remove' then
    update archive.members set profile=null where id=p_changes->>'remove';
  end if;
  receipt:=p_changes->'receipt';
  if receipt is not null then
    insert into archive.receipts(id,member_id,body)
      values(receipt->>'id',receipt#>>'{member,id}',receipt);
  end if;
  return true;
end $$;
revoke execute on function public.archive_read(uuid,text), public.archive_commit(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.archive_read(uuid,text), public.archive_commit(bigint,jsonb) to service_role;
insert into archive.catalog(products,promotions) values ($data$[{"id":"ash","version":1,"sku":"VD-M01-ASH","name":"Ash Gothic Fur-Trim Zip Hoodie","collection":"Menswear","price":4990,"sale":null,"image":"./ash.webp","weight":480,"fabric":"Brushed French terry","fit":"Boxy oversized","trim":"Shaggy taupe faux fur","detail":"Distressed gothic eagle print","hardware":"Heavy-gauge gunmetal zip","description":"Washed heather grey French terry with a dropped shoulder and wide ribbing. A distressed plastisol eagle and cross wrap from the chest onto the shoulder above a split kangaroo pocket.","stock":{"S":4,"M":12,"L":9,"XL":2},"threshold":3},{"id":"obsidian","version":1,"sku":"VD-W02-OBS","name":"Obsidian Fur-Trim Cropped Zip Hoodie","collection":"Womenswear","price":4590,"sale":null,"image":"./obsidian.webp","weight":420,"fabric":"Cotton fleece","fit":"Cropped, cinched waist","trim":"Ivory high-pile faux fur","detail":"Embroidered heritage crest","hardware":"Concealed tonal metal zip","description":"Sculpted matte obsidian fleece, cut close through the waist with elongated tapered sleeves. A small white heritage crest is embroidered at the left chest below a deep ivory-trimmed hood.","stock":{"S":7,"M":10,"L":5,"XL":1},"threshold":3}]$data$,$data$[{"id":"drop","version":1,"name":"Archive drop","code":"","scope":"Storewide","type":"Percent","value":20,"active":true,"start":"","end":""},{"id":"welcome","version":1,"name":"Member welcome","code":"VOID10","scope":"Storewide","type":"Percent","value":10,"active":true,"start":"","end":""}]$data$);
