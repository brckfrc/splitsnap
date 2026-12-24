-- Same output on both sides when the copy is complete (compare-hosted.sh).
-- Schema prefixes are removed: Postgres prints them depending on who asks.
select regexp_replace(line, '\m(public|auth|storage|extensions)\.', '', 'g') as line from (
select 'rows ' || t.s || '.' || t.n || ' ' ||
       (xpath('/row/c/text()', query_to_xml(format('select count(*) c from %I.%I', t.s, t.n), false, true, '')))[1]::text as line
from (select table_schema s, table_name n from information_schema.tables
      where table_type = 'BASE TABLE'
        and (table_schema in ('public', 'supabase_migrations')
             or (table_schema = 'auth' and table_name in ('users', 'identities', 'sessions', 'refresh_tokens', 'one_time_tokens', 'mfa_factors'))
             or (table_schema = 'storage' and table_name in ('buckets', 'objects')))) t
union all select 'sum expenses ' || coalesce(sum(amount), 0) from public.expenses
union all select 'sum settlements ' || coalesce(sum(amount), 0) from public.settlements
union all select 'policy ' || schemaname || '.' || tablename || '.' || policyname || ' ' || cmd || ' ' || md5(regexp_replace(coalesce(qual, '') || '|' || coalesce(with_check, ''), '\m(public|auth|storage|extensions)\.', '', 'g') || roles::text)
  from pg_policies where schemaname in ('public', 'storage')
union all select 'rls ' || relname || ' ' || relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
union all select 'trigger ' || n.nspname || '.' || c.relname || '.' || tgname from pg_trigger t join pg_class c on c.oid = tgrelid join pg_namespace n on n.oid = c.relnamespace
  where not tgisinternal and n.nspname in ('public', 'auth')
union all select 'function ' || p.oid::regprocedure || ' definer=' || prosecdef || ' ' || md5(prosrc) from pg_proc p where pronamespace = 'public'::regnamespace
union all select 'event trigger ' || evtname || ' ' || evtevent || ' ' || coalesce(evttags::text, '') || ' ' || evtenabled::text from pg_event_trigger e join pg_proc p on p.oid = e.evtfoid where p.pronamespace = 'public'::regnamespace
union all select 'publication ' || tablename from pg_publication_tables where pubname = 'supabase_realtime'
union all select 'table grant ' || c.relname || ' ' || coalesce(r.rolname, 'PUBLIC') || ' ' || string_agg(a.privilege_type, ',' order by a.privilege_type)
  from pg_class c cross join lateral aclexplode(c.relacl) a left join pg_roles r on r.oid = a.grantee
  where c.relnamespace = 'public'::regnamespace group by c.relname, r.rolname
union all select 'column grant ' || c.relname || '.' || t.attname || ' ' || coalesce(r.rolname, 'PUBLIC') || ' ' || string_agg(a.privilege_type, ',' order by a.privilege_type)
  from pg_class c join pg_attribute t on t.attrelid = c.oid cross join lateral aclexplode(t.attacl) a left join pg_roles r on r.oid = a.grantee
  where c.relnamespace = 'public'::regnamespace group by c.relname, t.attname, r.rolname
union all select 'function grant ' || p.oid::regprocedure || ' ' || r.rolname from pg_proc p cross join pg_roles r
  where pronamespace = 'public'::regnamespace and r.rolname in ('anon', 'authenticated', 'service_role') and has_function_privilege(r.oid, p.oid, 'execute')
) x order by 1;
