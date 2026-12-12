begin;

alter table public.fichajes
  add column registrado_por uuid,
  add column registrado_en timestamptz;

create function public.admin_registrar_salida_omitida(
  p_empleado uuid,
  p_fecha date,
  p_hora time without time zone,
  p_nota text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_local timestamp without time zone;
  v_salida timestamptz;
  v_entrada timestamptz;
  v_salida_existente timestamptz;
begin
  if v_admin is null or public.es_admin() is distinct from true then
    raise exception 'Esta cuenta no tiene acceso.' using errcode = '42501';
  end if;

  if p_empleado is null or p_fecha is null or p_hora is null or p_hora >= time '24:00' then
    raise exception 'Indica una hora de salida válida.';
  end if;

  v_local := p_fecha + p_hora;
  v_salida := v_local at time zone 'Europe/Madrid';
  if (v_salida at time zone 'Europe/Madrid') <> v_local or v_salida > clock_timestamp() then
    raise exception 'Indica una hora de salida válida que ya haya pasado.';
  end if;

  -- Serialize the check and insert with other corrections and tablet inserts.
  lock table public.fichajes in share row exclusive mode;
  select j.entrada, j.salida into v_entrada, v_salida_existente
  from public.jornadas j
  where j.empleado_id = p_empleado and j.fecha = p_fecha;

  if v_entrada is null or v_salida_existente is not null then
    raise exception 'La jornada ya no tiene una salida pendiente. Actualiza el resumen.';
  end if;
  if v_salida <= v_entrada then
    raise exception 'La salida debe ser posterior a la entrada.';
  end if;

  insert into public.fichajes (empleado_id, tipo, ts, origen, motivo, registrado_por, registrado_en)
  values (
    p_empleado, 'salida', v_salida, 'admin',
    'Salida omitida' || coalesce(' · ' || nullif(btrim(p_nota), ''), ''),
    v_admin, clock_timestamp()
  );
end;
$$;

revoke all on function public.admin_registrar_salida_omitida(uuid, date, time without time zone, text) from public, anon, authenticated;
grant execute on function public.admin_registrar_salida_omitida(uuid, date, time without time zone, text) to authenticated;

commit;
