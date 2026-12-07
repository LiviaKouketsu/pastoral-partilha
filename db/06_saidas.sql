drop table if exists saidas cascade;
create table saidas (
    id          serial primary key,
    data        date not null default current_date,
    variacao_id integer not null references variacoes(id),
    quantidade  numeric(10,2) not null check (quantidade > 0),
    criado_em   timestamptz not null default now()
);
create index idx_saidas_data on saidas (data);

create or replace function aplicar_saida()
returns trigger as $$
begin
    if (tg_op = 'INSERT') then
        update variacoes set quantidade_estoque = quantidade_estoque - new.quantidade
        where id = new.variacao_id;
    elsif (tg_op = 'DELETE') then
        update variacoes set quantidade_estoque = quantidade_estoque + old.quantidade
        where id = old.variacao_id;
    end if;
    return null;
end;
$$ language plpgsql;

create trigger trg_aplicar_saida
    after insert or delete on saidas
    for each row execute function aplicar_saida();

alter table saidas enable row level security;
drop policy if exists acesso_app on saidas;
create policy acesso_app on saidas for all to anon, authenticated using (true) with check (true);
