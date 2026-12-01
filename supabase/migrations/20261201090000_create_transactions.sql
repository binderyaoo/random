create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 80),
  amount bigint not null check (amount > 0),
  transaction_type text not null check (transaction_type in ('income', 'expense')),
  category text not null check (
    (transaction_type = 'income' and category in ('Цалин', 'Нэмэлт орлого', 'Бэлэг', 'Бусад'))
    or (
      transaction_type = 'expense'
      and category in ('Хоол хүнс', 'Тээвэр', 'Орон байр', 'Хэрэглээ', 'Эрүүл мэнд', 'Бусад')
    )
  ),
  transaction_date date not null,
  created_at timestamptz not null default now()
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, transaction_date desc, created_at desc);

alter table public.transactions enable row level security;

drop policy if exists "Users can read their transactions" on public.transactions;
create policy "Users can read their transactions"
  on public.transactions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can add their transactions" on public.transactions;
create policy "Users can add their transactions"
  on public.transactions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their transactions" on public.transactions;
create policy "Users can delete their transactions"
  on public.transactions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.transactions from anon;
grant select, insert, delete on public.transactions to authenticated;
