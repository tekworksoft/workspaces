-- Plan catalog seed. Values mirror packages/shared/src/plans.ts and can be
-- changed afterwards by the Super Admin without code changes.
insert into public.subscription_plans (code, name, monthly_price_usd_cents, annual_price_usd_cents, sort_order, entitlements)
values
  ('free', 'Free', 0, null, 0, '{"maxMembers":5,"maxProjects":3,"maxActiveTasks":500,"storageBytes":262144000,"activityRetentionDays":30,"aiRequestsPerMonth":15,"aiDocumentAnalysesPerMonth":3,"importsPerMonth":3,"recordsPerImport":100,"exportsPerMonth":5,"taskViews":"basic","sprintManagement":"basic","customBranding":"limited","customRoles":false,"automation":"limited","reporting":"basic","apiAccess":"none","sso":false,"prioritySupport":false}'),
  ('starter', 'Starter', 1200, null, 1, '{"maxMembers":15,"maxProjects":20,"maxActiveTasks":10000,"storageBytes":5368709120,"activityRetentionDays":90,"aiRequestsPerMonth":120,"aiDocumentAnalysesPerMonth":20,"importsPerMonth":30,"recordsPerImport":2000,"exportsPerMonth":50,"taskViews":"advanced","sprintManagement":"full","customBranding":"basic","customRoles":false,"automation":"standard","reporting":"standard","apiAccess":"limited","sso":false,"prioritySupport":false}'),
  ('professional', 'Professional', 3900, null, 2, '{"maxMembers":50,"maxProjects":100,"maxActiveTasks":100000,"storageBytes":26843545600,"activityRetentionDays":365,"aiRequestsPerMonth":450,"aiDocumentAnalysesPerMonth":80,"importsPerMonth":200,"recordsPerImport":10000,"exportsPerMonth":500,"taskViews":"full","sprintManagement":"full","customBranding":"full","customRoles":true,"automation":"advanced","reporting":"advanced","apiAccess":"full","sso":false,"prioritySupport":true}'),
  ('enterprise', 'Enterprise', null, null, 3, '{"maxMembers":null,"maxProjects":null,"maxActiveTasks":null,"storageBytes":null,"activityRetentionDays":null,"aiRequestsPerMonth":null,"aiDocumentAnalysesPerMonth":null,"importsPerMonth":null,"recordsPerImport":null,"exportsPerMonth":null,"taskViews":"full","sprintManagement":"full","customBranding":"full","customRoles":true,"automation":"custom","reporting":"custom","apiAccess":"full","sso":true,"prioritySupport":true}')
on conflict (code) do update set entitlements = excluded.entitlements;

-- Default AI provider. The key is read from the API's environment variable named in
-- api_key_ref; keys are never stored in the database. Further providers (OpenAI,
-- Gemini, Groq, OpenRouter, Ollama) are added by the Super Admin with their own
-- model names and prices after checking each provider's current terms.
insert into public.ai_provider_configs
  (provider, model, label, priority, api_key_ref, max_input_tokens, max_output_tokens,
   input_cost_micros_per_mtok, output_cost_micros_per_mtok, supports_vision)
values
  ('anthropic', 'claude-opus-5-5', 'Claude Opus 5.5', 10, 'ANTHROPIC_API_KEY', 24000, 4000, 4000000, 20000000, true)
on conflict (provider, model) do nothing;
