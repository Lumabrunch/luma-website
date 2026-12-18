-- Beveiliging (17-12-2026): anon-tabelrechten intrekken waar RLS anon toch al
-- alles weigert (geen policy, of alleen es_admin()). Dubbel slot.
revoke all on public.campanas, public.clientes, public.codigos,
  public.dashboard_claves, public.contratos_horas, public.nominas_import
  from anon;
