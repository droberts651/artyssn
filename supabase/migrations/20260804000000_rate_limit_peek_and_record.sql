-- check_rate_limit() checks-and-records in one atomic call, used as an early
-- gate before any real work happens. For the Anthropic-backed AI endpoints
-- (ai-listing-assistant, ai-story-writer, ai-suggest-tags), that meant every
-- call consumed a quota slot even when it failed before ever reaching Claude
-- (bad input, oversized image) or Claude itself errored/returned malformed
-- JSON — none of which cost anything or gave the artist a usable result, but
-- all counted the same as a successful generation. A user could burn through
-- their 10/hour cap via retries alone, well short of 10 real listings.
--
-- Splitting the operation in two lets the AI functions gate fast with
-- peek_rate_limit() (read-only, no charge) before doing any work, then only
-- record_rate_limit_usage() once Claude has actually responded successfully.
-- check_rate_limit() itself is untouched — every other rate-limited endpoint
-- keeps its existing check-and-record-together behavior.

CREATE OR REPLACE FUNCTION public.peek_rate_limit(
  p_identifier    TEXT,
  p_endpoint      TEXT,
  p_max_requests  INTEGER,
  p_window_seconds INTEGER
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  window_start TIMESTAMPTZ;
  request_count INTEGER;
BEGIN
  window_start := now() - (p_window_seconds * INTERVAL '1 second');

  SELECT COUNT(*)
  INTO request_count
  FROM public.rate_limit_events
  WHERE identifier = p_identifier
    AND endpoint   = p_endpoint
    AND created_at > window_start;

  RETURN request_count < p_max_requests;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_rate_limit_usage(
  p_identifier     TEXT,
  p_endpoint       TEXT,
  p_window_seconds INTEGER
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  window_start TIMESTAMPTZ;
BEGIN
  window_start := now() - (p_window_seconds * INTERVAL '1 second');

  INSERT INTO public.rate_limit_events (identifier, endpoint)
  VALUES (p_identifier, p_endpoint);

  DELETE FROM public.rate_limit_events
  WHERE identifier = p_identifier
    AND endpoint   = p_endpoint
    AND created_at <= window_start;
END;
$$;
