-- Después de publicar la función "recordar". Cambia PROYECTO y SECRETO antes de ejecutarlo.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('recordar', '* * * * *', $$
  select net.http_post(url := 'https://PROYECTO.supabase.co/functions/v1/recordar', headers := '{"x-cron-secret":"SECRETO"}'::jsonb)
$$);
