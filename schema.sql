-- 麻雀スコアアプリのテーブル定義
-- Supabase ダッシュボードの SQL Editor でまとめて実行してください。
--
-- ※ 同じ Supabase プロジェクトを他アプリと共有しても衝突しないよう、
--    テーブル名に mahjong_ の接頭辞を付けています。

-- 旧カレンダーアプリのテーブルを削除（データも消えます）
drop table if exists public.calendar_events;

-- 対局（その日の卓・メンバー・ルール）
create table if not exists public.mahjong_sessions (
  id            uuid primary key default gen_random_uuid(),
  title         text,                                  -- 任意のメモ（店名など）
  played_on     date not null default current_date,
  player_count  int  not null default 4 check (player_count in (3, 4)),
  players       jsonb not null,                        -- ["A","B","C","D"]（起家順）
  start_points  int  not null default 25000,           -- 持ち点
  return_points int  not null default 30000,           -- 返し
  uma           jsonb not null default '[20,10,-10,-20]', -- 着順ごとのウマ(pt)
  rounding      text not null default 'round56',       -- round56 / round45 / floor / none
  rate          int  not null default 0,               -- 1pt(=1000点)あたりの円
  chip_rate     int  not null default 0,               -- チップ1枚あたりの円
  fee           int  not null default 0,               -- 場代の合計(円)
  created_at    timestamptz not null default now()
);

-- 半荘ごとの点数
create table if not exists public.mahjong_games (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.mahjong_sessions(id) on delete cascade,
  scores      jsonb not null,               -- 素点 [32000, 28000, ...]（players と同じ順）
  chips       jsonb,                        -- チップ枚数 [2, -1, ...]（任意）
  created_at  timestamptz not null default now()
);

create index if not exists mahjong_games_session_idx
  on public.mahjong_games (session_id, created_at);

-- Row Level Security
alter table public.mahjong_sessions enable row level security;
alter table public.mahjong_games    enable row level security;

-- 現状はログイン機能が無いため、anon ロールに全操作を許可します。
drop policy if exists "anon all mahjong_sessions" on public.mahjong_sessions;
drop policy if exists "anon all mahjong_games"    on public.mahjong_games;

create policy "anon all mahjong_sessions"
  on public.mahjong_sessions for all
  using (true) with check (true);

create policy "anon all mahjong_games"
  on public.mahjong_games for all
  using (true) with check (true);
