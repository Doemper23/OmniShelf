-- Keeps followed series fresh without any user action: every 6 hours the `catalog` function
-- refreshes the shows that are due (running shows ~twice a day, finished ones rarely).
-- The function throttles itself to one run per 5 minutes and only touches rows that are already due.
create extension if not exists pg_net with schema extensions;
select cron.schedule(
  'catalog-refresh',
  '7 */6 * * *',
  $$select net.http_post(
      url := 'https://jxqtogzklrymgqvulsuc.supabase.co/functions/v1/catalog',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := '{"op":"refresh"}'::jsonb,
      timeout_milliseconds := 55000
    )$$
);
