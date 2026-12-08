-- -----------------------------------------------------------------------------
-- Provider health for the Super Admin: the last error a provider returned
-- (already stripped of anything that looks like a key) and the last success.
-- -----------------------------------------------------------------------------
alter table public.ai_provider_configs
  add column last_error text check (last_error is null or char_length(last_error) <= 500),
  add column last_error_at timestamptz,
  add column last_success_at timestamptz;

create or replace function app.admin_ai_providers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', id, 'provider', provider, 'model', model, 'label', label, 'isEnabled', is_enabled,
            'priority', priority, 'baseUrl', base_url, 'apiKeyRef', api_key_ref,
            'maxInputTokens', max_input_tokens, 'maxOutputTokens', max_output_tokens, 'timeoutMs', timeout_ms,
            'inputCostMicrosPerMtok', input_cost_micros_per_mtok,
            'outputCostMicrosPerMtok', output_cost_micros_per_mtok,
            'lastError', last_error, 'lastErrorAt', last_error_at, 'lastSuccessAt', last_success_at,
            'requests30d', (select count(*) from public.ai_usage_events e
                             where e.provider = c.provider and e.model = c.model
                               and e.created_at > now() - interval '30 days'),
            'failures30d', (select count(*) from public.ai_usage_events e
                             where e.provider = c.provider and e.model = c.model and e.outcome = 'failed'
                               and e.created_at > now() - interval '30 days'))
            order by priority, provider), '[]'::jsonb)
            from public.ai_provider_configs c);
end;
$$;
