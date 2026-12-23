-- 日付先行型（event_candidate_days）も含めて1年以上前のイベントIDを返すRPC
CREATE OR REPLACE FUNCTION public.find_old_events(threshold timestamp)
RETURNS TABLE(id uuid)
LANGUAGE sql
STABLE
SET search_path = public
AS \$\$
  SELECT e.id
  FROM public.events e
  LEFT JOIN (
    SELECT event_id, MAX(end_time) AS max_end_time
    FROM public.event_dates
    GROUP BY event_id
  ) d ON e.id = d.event_id
  LEFT JOIN (
    SELECT event_id, (MAX(local_date) + 1)::timestamp AS max_day_end
    FROM public.event_candidate_days
    GROUP BY event_id
  ) cd ON e.id = cd.event_id
  WHERE (d.max_end_time IS NULL OR d.max_end_time < threshold)
    AND (cd.max_day_end IS NULL OR cd.max_day_end < threshold)
    AND (e.last_accessed_at IS NULL OR e.last_accessed_at < threshold);
\$\$;
