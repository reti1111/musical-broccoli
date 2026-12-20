create table if not exists public.daily_puzzle_bank(
 id smallint primary key,
 puzzle_key text not null unique,
 title text not null,
 theme text not null,
 difficulty text not null check(difficulty in ('Kolay','Orta','Zor')),
 rating integer not null check(rating between 100 and 4000),
 fen text not null,
 solution_uci text not null,
 created_at timestamptz not null default now()
);
insert into public.daily_puzzle_bank(id,puzzle_key,title,theme,difficulty,rating,fen,solution_uci) values
(1,"rook-net-normal","Kale desteğiyle mat","Hat kontrolü","Orta",1150,"7k/6pp/5Q2/8/8/8/8/6RK w - - 0 1","f6g7"),
(2,"rook-net-ayna","Kale desteğiyle mat","Hat kontrolü","Orta",1150,"k7/pp6/2Q5/8/8/8/8/KR6 w - - 0 1","c6b7"),
(3,"rook-net-ters-renk","Kale desteğiyle mat","Hat kontrolü","Orta",1150,"6rk/8/8/8/8/5q2/6PP/7K b - - 0 1","f3g2"),
(4,"rook-net-donus","Kale desteğiyle mat","Hat kontrolü","Orta",1150,"kr6/8/8/8/8/2q5/PP6/K7 b - - 0 1","c3b2"),
(5,"king-support-normal","Şahın koruduğu kare","Korunan mat karesi","Kolay",950,"k7/8/1QK5/8/8/8/8/8 w - - 0 1","b6b7"),
(6,"king-support-ayna","Şahın koruduğu kare","Korunan mat karesi","Kolay",950,"7k/8/5KQ1/8/8/8/8/8 w - - 0 1","g6g7"),
(7,"king-support-ters-renk","Şahın koruduğu kare","Korunan mat karesi","Kolay",950,"8/8/8/8/8/1qk5/8/K7 b - - 0 1","b3b2"),
(8,"king-support-donus","Şahın koruduğu kare","Korunan mat karesi","Kolay",950,"8/8/8/8/8/5kq1/8/7K b - - 0 1","g3g2"),
(9,"queen-net-normal","Vezir ağı","Şah kaçış kareleri","Kolay",850,"7k/8/5KQ1/8/8/8/8/8 w - - 0 1","g6g7"),
(10,"queen-net-ayna","Vezir ağı","Şah kaçış kareleri","Kolay",850,"k7/8/1QK5/8/8/8/8/8 w - - 0 1","b6b7"),
(11,"queen-net-ters-renk","Vezir ağı","Şah kaçış kareleri","Kolay",850,"8/8/8/8/8/5kq1/8/7K b - - 0 1","g3g2"),
(12,"queen-net-donus","Vezir ağı","Şah kaçış kareleri","Kolay",850,"8/8/8/8/8/1qk5/8/K7 b - - 0 1","b3b2"),
(13,"queen-finish-normal","Son kare","Korunan vezir fedası","Orta",1050,"7k/5Q2/5K2/8/8/8/8/8 w - - 0 1","f7g7"),
(14,"queen-finish-ayna","Son kare","Korunan vezir fedası","Orta",1050,"k7/2Q5/2K5/8/8/8/8/8 w - - 0 1","c7b7"),
(15,"queen-finish-ters-renk","Son kare","Korunan vezir fedası","Orta",1050,"8/8/8/8/8/5k2/5q2/7K b - - 0 1","f2g2"),
(16,"queen-finish-donus","Son kare","Korunan vezir fedası","Orta",1050,"8/8/8/8/8/2k5/2q5/K7 b - - 0 1","c2b2")
on conflict(id) do update set puzzle_key=excluded.puzzle_key,title=excluded.title,theme=excluded.theme,difficulty=excluded.difficulty,rating=excluded.rating,fen=excluded.fen,solution_uci=excluded.solution_uci;
create table if not exists public.daily_puzzles(
 puzzle_date date primary key check(puzzle_date between date '2026-01-01' and date '2027-12-31'),
 puzzle_id smallint not null references public.daily_puzzle_bank(id)
);
insert into public.daily_puzzles(puzzle_date,puzzle_id)
select day::date, (mod((day::date-date '2026-01-01'),16)+1)::smallint
from generate_series(date '2026-01-01',date '2027-12-31',interval '1 day') day
on conflict(puzzle_date) do update set puzzle_id=excluded.puzzle_id;
create table if not exists public.daily_puzzle_completions(
 user_id uuid not null references auth.users(id) on delete cascade,
 puzzle_date date not null references public.daily_puzzles(puzzle_date) on delete cascade,
 puzzle_id smallint not null references public.daily_puzzle_bank(id),
 solved_at timestamptz not null default now(),
 primary key(user_id,puzzle_date)
);
create index if not exists daily_puzzle_completions_user_date_idx on public.daily_puzzle_completions(user_id,puzzle_date desc);
alter table public.daily_puzzle_bank enable row level security;
alter table public.daily_puzzles enable row level security;
alter table public.daily_puzzle_completions enable row level security;
revoke all on public.daily_puzzle_bank from anon,authenticated;
revoke all on public.daily_puzzles from anon,authenticated;
revoke all on public.daily_puzzle_completions from anon,authenticated;
grant all on public.daily_puzzle_bank to service_role;
grant all on public.daily_puzzles to service_role;
grant all on public.daily_puzzle_completions to service_role;
