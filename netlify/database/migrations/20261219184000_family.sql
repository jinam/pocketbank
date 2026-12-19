create table if not exists members(
 id int generated always as identity primary key,
 name text not null, username text unique not null, password text not null,
 parent boolean not null default false,
 allowance integer not null default 60000, rate integer not null default 150,
 cursor text not null, goal text not null default '', target integer not null default 0
);
create unique index if not exists one_parent on members(parent) where parent;
create table if not exists entries(
 id int generated always as identity primary key, child int not null references members,
 day text not null, kind text not null, amount bigint not null, note text not null,
 request uuid unique
);
create unique index if not exists monthly on entries(child,day,kind) where kind in ('interest','allowance');
create table if not exists sessions(token text primary key, member int references members, expires timestamptz not null);
create table if not exists attempts(source text primary key, count integer not null, until_at timestamptz not null);
