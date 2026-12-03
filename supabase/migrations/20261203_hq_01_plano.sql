-- LUMA HQ 01: plattegrond van het restaurant voor het virtuele kantoor in /admin (tab LUMA HQ).
-- Eén rij (id = 1). Alleen admin (es_admin) mag lezen en schrijven. Wijzigingen komen in historial als die trigger bestaat.
create table if not exists public.hq_plano (
  id int primary key default 1 check (id = 1),
  plano jsonb not null,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid default auth.uid()
);
alter table public.hq_plano enable row level security;
revoke all on public.hq_plano from anon;
drop policy if exists hq_plano_admin on public.hq_plano;
create policy hq_plano_admin on public.hq_plano for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

create or replace function public.hq_plano_tocar() returns trigger language plpgsql set search_path = public as $$
begin new.actualizado_en := now(); new.actualizado_por := auth.uid(); return new; end $$;
drop trigger if exists hq_plano_tocar on public.hq_plano;
create trigger hq_plano_tocar before insert or update on public.hq_plano for each row execute function public.hq_plano_tocar();

-- Voorlopige plattegrond die Hendrik op 3-12-2026 tekende.
insert into public.hq_plano (id, plano) values (1, $plano${"version": 1, "unit": "schetsraster", "shapes": [{"kind": "door", "from": [0, 400], "to": [0, 280], "label": "", "rotation": 270}, {"kind": "table", "from": [220, 280], "to": [40, 40], "label": ""}, {"kind": "table", "from": [20, 280], "to": [300, 140], "label": "", "rotation": 90}, {"kind": "table", "from": [300, 280], "to": [240, 80], "label": ""}, {"kind": "table", "from": [40, 560], "to": [300, 80], "label": "", "rotation": 180}, {"kind": "table", "from": [160, 580], "to": [200, 580], "label": "", "rotation": 90}, {"kind": "table", "from": [160, 500], "to": [420, 580], "label": "", "rotation": 90}, {"kind": "table", "from": [280, 580], "to": [360, 580], "label": "", "rotation": 270}, {"kind": "table", "from": [280, 500], "to": [360, 480], "label": "", "rotation": 270}, {"kind": "table", "from": [540, 580], "to": [540, 580], "label": "", "rotation": 270}, {"kind": "wall", "from": [0, 200], "to": [1000, 200], "label": ""}, {"kind": "bar", "from": [340, 220], "to": [660, 380], "label": ""}, {"kind": "kitchen", "from": [660, 220], "to": [760, 380], "label": "Afwashokje"}, {"kind": "terrace", "from": [760, 220], "to": [840, 380], "label": "Mannen-wc"}, {"kind": "terrace", "from": [840, 220], "to": [980, 380], "label": "Vrouwen-wc"}, {"kind": "office", "from": [1000, 500], "to": [1000, 500], "label": "", "rotation": 90}, {"kind": "table", "from": [400, 580], "to": [360, 580], "label": "", "rotation": 90}, {"kind": "table", "from": [400, 500], "to": [360, 500], "label": "", "rotation": 90}, {"kind": "table", "from": [120, 280], "to": [120, 280], "label": "", "rotation": 90}, {"kind": "terrace", "from": [1000, 580], "to": [820, 620], "label": "Kast"}]}$plano$::jsonb)
on conflict (id) do nothing;
