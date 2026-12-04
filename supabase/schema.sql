-- Supabase-ready schema for the portfolio (LinkedIn posts, site content, blog).
-- Focus OS tables live in focus-accounts.sql + focus-v2.sql (run after migrations.sql).
-- Enable Row Level Security before using this in production.

create table if not exists public.linkedin_posts (
  id text primary key,
  title text not null,
  url text not null,
  published_at date not null,
  summary text not null default '',
  tags text[] not null default '{}',
  featured boolean not null default false,
  embed_html text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_content (
  id text primary key default 'main',
  content jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.blog_posts (
  slug text primary key,
  title text not null,
  excerpt text not null,
  date date not null,
  tags text[] not null default '{}',
  cover text not null,
  reading_time text not null,
  markdown text not null default '',
  body text not null,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.blog_posts add column if not exists markdown text not null default '';

alter table public.linkedin_posts enable row level security;
alter table public.site_content enable row level security;
alter table public.blog_posts enable row level security;

-- For a public demo, replace these policies with authenticated user-owned policies.
-- create policy "Read public linkedin posts" on public.linkedin_posts for select using (true);
create policy "Read public blog posts" on public.blog_posts for select using (published = true);
create policy "Read site content" on public.site_content for select using (true);
