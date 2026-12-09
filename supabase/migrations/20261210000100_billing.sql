-- =============================================================================
-- Billing: platform pricing settings (markup, tax, PKR rate), cost-based plan
-- prices, manual payments verified by a Super Admin, Paddle card payments
-- confirmed only by signed webhooks, invoices, and receipt storage.
--
-- A subscription is never activated from the browser: manual payments need an
-- admin's approval and card payments need Paddle's signed webhook. Lapsed paid
-- subscriptions fall back to Free; nothing is deleted.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Settings (one row)
-- -----------------------------------------------------------------------------
create table public.billing_settings (
  id boolean primary key default true check (id),
  markup_percent numeric(7, 2) not null default 0 check (markup_percent between -90 and 1000),
  tax_label text not null default 'Tax' check (char_length(tax_label) between 1 and 40),
  tax_percent numeric(5, 2) not null default 0 check (tax_percent between 0 and 100),
  pkr_per_usd numeric(12, 4) not null default 280 check (pkr_per_usd > 0),
  annual_months_charged integer not null default 10 check (annual_months_charged between 1 and 12),
  grace_days integer not null default 3 check (grace_days between 0 and 60),
  manual_methods text[] not null default array['bank_transfer']
    check (manual_methods <@ array['bank_transfer', 'jazzcash', 'easypaisa']),
  manual_instructions text not null default '' check (char_length(manual_instructions) <= 4000),
  seller_details text not null default '' check (char_length(seller_details) <= 1000),
  card_enabled boolean not null default false,
  cost_model jsonb not null default '{"fixedMonthlyUsd":45,"aiRequestUsd":0.04,"aiDocumentUsd":0.06,"storageGbUsd":0.021,"paymentFeePercent":5,"paymentFeeFixedUsd":0.5}'::jsonb,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);
insert into public.billing_settings (id) values (true);
alter table public.billing_settings enable row level security;
revoke all on public.billing_settings from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Cost-based list prices (see DECISIONS.md). Only prices and AI allowances
-- change; every other limit stays as the admin set it.
-- -----------------------------------------------------------------------------
update public.subscription_plans
   set entitlements = entitlements || '{"aiRequestsPerMonth":15,"aiDocumentAnalysesPerMonth":3}', updated_at = now()
 where code = 'free';
update public.subscription_plans
   set monthly_price_usd_cents = 1200,
       entitlements = entitlements || '{"aiRequestsPerMonth":120,"aiDocumentAnalysesPerMonth":20}', updated_at = now()
 where code = 'starter';
update public.subscription_plans
   set monthly_price_usd_cents = 3900,
       entitlements = entitlements || '{"aiRequestsPerMonth":450,"aiDocumentAnalysesPerMonth":80}', updated_at = now()
 where code = 'professional';

-- -----------------------------------------------------------------------------
-- Subscriptions, payments, invoices
-- -----------------------------------------------------------------------------
-- 'admin': set by a Super Admin (no expiry check); 'manual' and 'paddle' are paid
-- periods that lapse to Free after current_period_end + grace days.
alter table public.subscriptions
  add column billing_provider text not null default 'admin'
    check (billing_provider in ('admin', 'manual', 'paddle')),
  add column provider_subscription_id text unique,
  add column provider_customer_id text;

alter table public.payments drop constraint payments_status_check;
alter table public.payments
  add constraint payments_status_check
    check (status in ('pending', 'awaiting_verification', 'succeeded', 'rejected', 'failed',
                      'refunded', 'partially_refunded')),
  add column method text check (method in ('bank_transfer', 'jazzcash', 'easypaisa', 'card')),
  add column subtotal_minor bigint check (subtotal_minor >= 0),
  add column tax_minor bigint not null default 0 check (tax_minor >= 0),
  add column tax_label text,
  add column tax_percent numeric(5, 2) not null default 0,
  add column markup_percent numeric(7, 2) not null default 0,
  add column period_start timestamptz,
  add column period_end timestamptz,
  add column payer_note text check (char_length(payer_note) <= 1000),
  add column review_note text check (char_length(review_note) <= 500);
create index payments_workspace_idx on public.payments (workspace_id, created_at desc);
create index payments_status_idx on public.payments (status, created_at desc);

create sequence public.invoice_number_seq;
alter table public.invoices
  add column subtotal_minor bigint,
  add column tax_minor bigint not null default 0,
  add column period_start timestamptz,
  add column period_end timestamptz;
create index invoices_workspace_idx on public.invoices (workspace_id, issued_at desc);

-- -----------------------------------------------------------------------------
-- Effective entitlements: paid periods lapse to Free after the grace days.
-- -----------------------------------------------------------------------------
create or replace function app.entitlements(p_workspace_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(p.entitlements, '{}'::jsonb) || coalesce(s.entitlement_overrides, '{}'::jsonb)
  from public.subscriptions s
  join public.subscription_plans p on p.code = case
      when (s.status in ('trialing', 'active', 'past_due')
            or (s.status = 'grace' and s.grace_until > now()))
       and (s.billing_provider = 'admin'
            or s.current_period_end
               + make_interval(days => coalesce((select b.grace_days from public.billing_settings b), 3)) > now())
      then s.plan_code else 'free' end
  where s.workspace_id = p_workspace_id
$$;

-- A plan set by a Super Admin (e.g. a partner or a deal paid outside the app)
-- does not lapse; it replaces any paid period.
create or replace function app.admin_set_plan(
  p_workspace_id uuid, p_plan_code text, p_period_end timestamptz, p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  perform app_private.require_platform_admin();
  if coalesce(trim(p_reason), '') = '' then
    raise exception using errcode = '22023', message = 'REASON_REQUIRED';
  end if;
  if not exists (select 1 from public.subscription_plans where code = p_plan_code and is_active) then
    raise exception using errcode = '22023', message = 'UNKNOWN_PLAN';
  end if;
  select plan_code into v_old from public.subscriptions where workspace_id = p_workspace_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  update public.subscriptions
     set plan_code = p_plan_code, status = 'active', grace_until = null, billing_provider = 'admin',
         current_period_start = now(),
         current_period_end = coalesce(p_period_end, now() + interval '1 month'),
         updated_at = now()
   where workspace_id = p_workspace_id;
  perform app_private.write_audit(p_workspace_id, 'admin.plan_changed', 'workspace', p_workspace_id::text,
    jsonb_build_object('from', v_old, 'to', p_plan_code, 'periodEnd', p_period_end, 'reason', trim(p_reason)));
end;
$$;

-- The plan a workspace is actually on right now (after lapses).
create function app_private.effective_plan(p_workspace_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when (s.status in ('trialing', 'active', 'past_due') or (s.status = 'grace' and s.grace_until > now()))
     and (s.billing_provider = 'admin'
          or s.current_period_end
             + make_interval(days => coalesce((select b.grace_days from public.billing_settings b), 3)) > now())
    then s.plan_code else 'free' end
  from public.subscriptions s where s.workspace_id = p_workspace_id
$$;

-- -----------------------------------------------------------------------------
-- Price formula. Mirrors packages/shared/src/pricing.ts (quotePlan); a database
-- test checks both agree. Returns NULL for plans priced on request.
-- -----------------------------------------------------------------------------
create function app_private.plan_quote(
  p_plan_code text, p_interval text, p_currency text, p_with_tax boolean
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.billing_settings;
  v_base integer;
  v_sub numeric;
  v_tax numeric;
begin
  if p_interval not in ('month', 'year') or p_currency not in ('USD', 'PKR') then
    raise exception using errcode = '22023', message = 'INVALID_QUOTE';
  end if;
  select * into s from public.billing_settings where id;
  select monthly_price_usd_cents into v_base
    from public.subscription_plans where code = p_plan_code and is_active;
  if not found then
    raise exception using errcode = '22023', message = 'UNKNOWN_PLAN';
  end if;
  if v_base is null then
    return null;
  end if;
  v_sub := greatest(0, round(v_base::numeric * (100 + s.markup_percent) / 100));
  v_sub := v_sub * case when p_interval = 'year' then s.annual_months_charged else 1 end;
  if p_currency = 'PKR' then
    v_sub := round(v_sub / 100 * s.pkr_per_usd / 10) * 10 * 100;
  end if;
  v_tax := case when p_with_tax then v_sub * s.tax_percent / 100 else 0 end;
  v_tax := case when p_currency = 'PKR' then round(v_tax / 100) * 100 else round(v_tax) end;
  return jsonb_build_object(
    'currency', p_currency, 'interval', p_interval,
    'subtotal', v_sub::bigint, 'tax', v_tax::bigint, 'total', (v_sub + v_tax)::bigint,
    'taxLabel', s.tax_label, 'taxPercent', case when p_with_tax then s.tax_percent else 0 end,
    'markupPercent', s.markup_percent);
end;
$$;

-- Public pricing for the website and the in-app pricing table (no costs, no bank details).
create function public.pricing_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select jsonb_build_object(
        'markupPercent', b.markup_percent, 'taxLabel', b.tax_label, 'taxPercent', b.tax_percent,
        'pkrPerUsd', b.pkr_per_usd, 'annualMonthsCharged', b.annual_months_charged,
        'cardEnabled', b.card_enabled, 'manualMethods', to_jsonb(b.manual_methods))
      from public.billing_settings b where b.id),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object(
        'code', p.code, 'name', p.name, 'monthlyPriceUsdCents', p.monthly_price_usd_cents,
        'entitlements', p.entitlements) order by p.sort_order), '[]'::jsonb)
      from public.subscription_plans p where p.is_public and p.is_active))
$$;
revoke all on function public.pricing_catalog() from public;
grant execute on function public.pricing_catalog() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Activation (shared by admin approval and Paddle webhooks)
-- -----------------------------------------------------------------------------
create function app_private.activate_payment(
  p_payment_id uuid, p_period_start timestamptz default null, p_period_end timestamptz default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.payments;
  v_sub public.subscriptions;
  v_start timestamptz;
  v_end timestamptz;
  v_invoice uuid;
  v_plan_name text;
  v_lines jsonb;
begin
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  if v_pay.status = 'succeeded' then
    return (select id from public.invoices where payment_id = p_payment_id limit 1);
  end if;
  select * into v_sub from public.subscriptions where workspace_id = v_pay.workspace_id for update;

  -- Renewing the same paid plan early extends the current period instead of
  -- losing the days already paid for.
  v_start := coalesce(p_period_start,
    case when v_sub.plan_code = v_pay.plan_code and v_sub.billing_provider = v_pay.provider
              and v_sub.status = 'active' and v_sub.current_period_end > now()
         then v_sub.current_period_end else now() end);
  v_end := coalesce(p_period_end,
    v_start + case when v_pay.billing_interval = 'year' then interval '1 year' else interval '1 month' end);

  update public.subscriptions
     set plan_code = v_pay.plan_code, status = 'active', grace_until = null,
         billing_interval = coalesce(v_pay.billing_interval, 'month'), currency = v_pay.currency,
         billing_provider = v_pay.provider, current_period_start = v_start, current_period_end = v_end,
         cancel_at_period_end = false, updated_at = now()
   where workspace_id = v_pay.workspace_id;

  update public.payments
     set status = 'succeeded', verified_by = auth.uid(), verified_at = now(),
         period_start = v_start, period_end = v_end, updated_at = now()
   where id = p_payment_id;

  select name into v_plan_name from public.subscription_plans where code = v_pay.plan_code;
  v_lines := jsonb_build_array(jsonb_build_object(
    'description', format('TaskForge %s plan, %s', v_plan_name,
                          case when v_pay.billing_interval = 'year' then '1 year' else '1 month' end),
    'amount', coalesce(v_pay.subtotal_minor, v_pay.amount_minor)));
  if v_pay.tax_minor > 0 then
    v_lines := v_lines || jsonb_build_object(
      'description', format('%s (%s%%)', coalesce(v_pay.tax_label, 'Tax'), v_pay.tax_percent),
      'amount', v_pay.tax_minor);
  end if;

  insert into public.invoices (workspace_id, number, payment_id, amount_minor, subtotal_minor, tax_minor,
                               currency, line_items, status, paid_at, period_start, period_end)
  values (v_pay.workspace_id,
          'TF-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 6, '0'),
          p_payment_id, v_pay.amount_minor, coalesce(v_pay.subtotal_minor, v_pay.amount_minor),
          v_pay.tax_minor, v_pay.currency, v_lines, 'paid', now(), v_start, v_end)
  returning id into v_invoice;

  perform app_private.write_audit(v_pay.workspace_id, 'billing.payment_succeeded', 'payment', p_payment_id::text,
    jsonb_build_object('plan', v_pay.plan_code, 'amountMinor', v_pay.amount_minor, 'currency', v_pay.currency,
                       'provider', v_pay.provider, 'periodEnd', v_end));
  return v_invoice;
end;
$$;
revoke all on function app_private.activate_payment(uuid, timestamptz, timestamptz) from public;

-- -----------------------------------------------------------------------------
-- Workspace side
-- -----------------------------------------------------------------------------
create function app_private.require_billing(p_workspace_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has_permission(p_workspace_id, 'workspace.billing.manage') then
    raise exception using errcode = '42501', message = 'BILLING_PERMISSION_REQUIRED';
  end if;
end;
$$;
revoke all on function app_private.require_billing(uuid) from public;

create function app.billing_overview(p_workspace_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  perform app_private.require_billing(p_workspace_id);
  select jsonb_build_object(
    'subscription', (select jsonb_build_object(
        'planCode', s.plan_code, 'effectivePlanCode', app_private.effective_plan(s.workspace_id),
        'status', s.status, 'interval', s.billing_interval, 'currency', s.currency,
        'provider', s.billing_provider, 'periodStart', s.current_period_start,
        'periodEnd', s.current_period_end, 'cancelAtPeriodEnd', s.cancel_at_period_end,
        'graceDays', b.grace_days)
      from public.subscriptions s cross join public.billing_settings b
      where s.workspace_id = p_workspace_id),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'createdAt', p.created_at, 'planCode', p.plan_code, 'interval', p.billing_interval,
        'method', p.method, 'provider', p.provider, 'reference', p.provider_reference,
        'currency', p.currency, 'amount', p.amount_minor, 'subtotal', p.subtotal_minor, 'tax', p.tax_minor,
        'status', p.status, 'reviewNote', p.review_note, 'periodEnd', p.period_end) order by p.created_at desc), '[]'::jsonb)
      from (select * from public.payments where workspace_id = p_workspace_id
             and status <> 'pending' order by created_at desc limit 50) p),
    'invoices', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'number', i.number, 'issuedAt', i.issued_at, 'amount', i.amount_minor,
        'currency', i.currency, 'status', i.status, 'periodStart', i.period_start, 'periodEnd', i.period_end)
        order by i.issued_at desc), '[]'::jsonb)
      from (select * from public.invoices where workspace_id = p_workspace_id
             order by issued_at desc limit 50) i),
    'manualMethods', (select to_jsonb(manual_methods) from public.billing_settings where id),
    'manualInstructions', (select manual_instructions from public.billing_settings where id),
    'cardEnabled', (select card_enabled from public.billing_settings where id),
    'awaitingVerification', exists (select 1 from public.payments
                                     where workspace_id = p_workspace_id and status = 'awaiting_verification'))
  into v;
  return v;
end;
$$;

create function app.submit_manual_payment(
  p_workspace_id uuid, p_plan_code text, p_interval text, p_currency text, p_method text,
  p_reference text, p_proof_path text, p_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.billing_settings;
  v_quote jsonb;
  v_id uuid;
begin
  perform app_private.require_billing(p_workspace_id);
  select * into s from public.billing_settings where id;
  if not (p_method = any (s.manual_methods)) then
    raise exception using errcode = '22023', message = 'METHOD_NOT_AVAILABLE';
  end if;
  if p_plan_code = 'free' then
    raise exception using errcode = '22023', message = 'FREE_PLAN_NEEDS_NO_PAYMENT';
  end if;
  if p_proof_path is not null and split_part(p_proof_path, '/', 1) <> p_workspace_id::text then
    raise exception using errcode = '22023', message = 'INVALID_PROOF_PATH';
  end if;
  if coalesce(trim(p_reference), '') = '' then
    raise exception using errcode = '22023', message = 'REFERENCE_REQUIRED';
  end if;
  perform 1 from public.subscriptions where workspace_id = p_workspace_id for update;
  if exists (select 1 from public.payments
              where workspace_id = p_workspace_id and status = 'awaiting_verification') then
    raise exception using errcode = '22023', message = 'PAYMENT_ALREADY_PENDING';
  end if;
  v_quote := app_private.plan_quote(p_plan_code, p_interval, p_currency, true);
  if v_quote is null then
    raise exception using errcode = '22023', message = 'CONTACT_SALES';
  end if;
  insert into public.payments (workspace_id, provider, provider_reference, idempotency_key, method,
                               amount_minor, subtotal_minor, tax_minor, tax_label, tax_percent, markup_percent,
                               currency, status, plan_code, billing_interval, proof_path, payer_note, created_by)
  values (p_workspace_id, 'manual', trim(p_reference), gen_random_uuid()::text, p_method,
          (v_quote ->> 'total')::bigint, (v_quote ->> 'subtotal')::bigint, (v_quote ->> 'tax')::bigint,
          v_quote ->> 'taxLabel', (v_quote ->> 'taxPercent')::numeric, (v_quote ->> 'markupPercent')::numeric,
          p_currency, 'awaiting_verification', p_plan_code, p_interval, p_proof_path,
          nullif(trim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;
  perform app_private.write_audit(p_workspace_id, 'billing.payment_submitted', 'payment', v_id::text,
    jsonb_build_object('plan', p_plan_code, 'interval', p_interval, 'method', p_method,
                       'amountMinor', (v_quote ->> 'total')::bigint, 'currency', p_currency));
  return v_id;
exception
  when unique_violation then
    raise exception using errcode = '22023', message = 'REFERENCE_ALREADY_USED';
end;
$$;

create function app.billing_invoice(p_workspace_id uuid, p_invoice_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  perform app_private.require_billing(p_workspace_id);
  select jsonb_build_object(
    'number', i.number, 'issuedAt', i.issued_at, 'paidAt', i.paid_at, 'status', i.status,
    'currency', i.currency, 'amount', i.amount_minor, 'subtotal', i.subtotal_minor, 'tax', i.tax_minor,
    'lineItems', i.line_items, 'periodStart', i.period_start, 'periodEnd', i.period_end,
    'workspaceName', w.name, 'ownerName', o.display_name, 'ownerEmail', o.email,
    'method', p.method, 'reference', p.provider_reference,
    'sellerDetails', (select seller_details from public.billing_settings where id))
    into v
    from public.invoices i
    join public.workspaces w on w.id = i.workspace_id
    join public.profiles o on o.id = w.owner_id
    left join public.payments p on p.id = i.payment_id
   where i.id = p_invoice_id and i.workspace_id = p_workspace_id;
  if v is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  return v;
end;
$$;

-- -----------------------------------------------------------------------------
-- Super Admin side
-- -----------------------------------------------------------------------------
-- query: { search, status, method, sort, dir, limit, offset }; sort: created | amount | workspace | status
create function app.admin_payments_page(p_query jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_search text := nullif(trim(coalesce(p_query ->> 'search', '')), '');
  v_status text := nullif(p_query ->> 'status', '');
  v_method text := nullif(p_query ->> 'method', '');
  v_limit int := least(greatest(coalesce((p_query ->> 'limit')::int, 25), 1), 100);
  v_offset int := greatest(coalesce((p_query ->> 'offset')::int, 0), 0);
  v_dir text := case when lower(coalesce(p_query ->> 'dir', 'desc')) = 'asc' then 'asc' else 'desc' end;
  v_order text := case coalesce(p_query ->> 'sort', 'created')
    when 'amount' then 'usd_value'
    when 'workspace' then 'lower(workspace_name)'
    when 'status' then 'status'
    else 'created_at' end;
  v jsonb;
begin
  perform app_private.require_platform_admin();
  execute format($q$
    with base as (
      select p.id, p.created_at, p.status, p.method, p.provider, p.provider_reference, p.currency,
             p.amount_minor, p.subtotal_minor, p.tax_minor, p.tax_label, p.plan_code, p.billing_interval,
             p.proof_path, p.payer_note, p.review_note, p.verified_at, p.period_end,
             case when p.currency = 'USD' then p.amount_minor
                  else p.amount_minor / nullif((select pkr_per_usd from public.billing_settings where id), 0) end
               as usd_value,
             w.id as workspace_id, w.name as workspace_name, w.slug,
             o.email as owner_email, o.display_name as owner_name,
             r.display_name as reviewer_name
        from public.payments p
        join public.workspaces w on w.id = p.workspace_id
        join public.profiles o on o.id = w.owner_id
        left join public.profiles r on r.id = p.verified_by
       where p.status <> 'pending'
         and ($1::text is null or w.name ilike '%%' || $1 || '%%' or w.slug ilike '%%' || $1 || '%%'
              or o.email ilike '%%' || $1 || '%%' or p.provider_reference ilike '%%' || $1 || '%%')
         and ($2::text is null or p.status = $2)
         and ($3::text is null or p.method = $3)
    ), page as (
      select base.*, row_number() over (order by %s %s nulls last, id) as rn
        from base order by rn limit $4 offset $5
    )
    select jsonb_build_object(
      'total', (select count(*) from base),
      'awaiting', (select count(*) from public.payments where status = 'awaiting_verification'),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'createdAt', created_at, 'status', status, 'method', method, 'provider', provider,
          'reference', provider_reference, 'currency', currency, 'amount', amount_minor,
          'subtotal', subtotal_minor, 'tax', tax_minor, 'taxLabel', tax_label, 'planCode', plan_code,
          'interval', billing_interval, 'proofPath', proof_path, 'payerNote', payer_note,
          'reviewNote', review_note, 'reviewedAt', verified_at, 'reviewerName', reviewer_name,
          'periodEnd', period_end, 'workspaceId', workspace_id, 'workspaceName', workspace_name,
          'slug', slug, 'ownerEmail', owner_email, 'ownerName', owner_name) order by rn)
        from page), '[]'::jsonb))
  $q$, v_order, v_dir)
  into v
  using v_search, v_status, v_method, v_limit, v_offset;
  return v;
end;
$$;

-- Approve (activates the plan and issues an invoice) or reject with a reason.
-- Returns what the API needs to email the workspace owner.
create function app.admin_review_payment(p_payment_id uuid, p_approve boolean, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.payments;
  v_invoice uuid;
begin
  perform app_private.require_platform_admin();
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  if v_pay.status <> 'awaiting_verification' then
    raise exception using errcode = '22023', message = 'PAYMENT_NOT_AWAITING';
  end if;
  if p_approve then
    v_invoice := app_private.activate_payment(p_payment_id);
    update public.payments set review_note = nullif(trim(coalesce(p_note, '')), '') where id = p_payment_id;
  else
    if char_length(trim(coalesce(p_note, ''))) < 3 then
      raise exception using errcode = '22023', message = 'REASON_REQUIRED';
    end if;
    update public.payments
       set status = 'rejected', review_note = trim(p_note), verified_by = auth.uid(), verified_at = now(),
           updated_at = now()
     where id = p_payment_id;
    perform app_private.write_audit(v_pay.workspace_id, 'billing.payment_rejected', 'payment', p_payment_id::text,
      jsonb_build_object('reason', trim(p_note), 'amountMinor', v_pay.amount_minor, 'currency', v_pay.currency));
  end if;
  return (select jsonb_build_object(
      'workspaceId', w.id, 'workspaceName', w.name, 'ownerEmail', o.email, 'ownerName', o.display_name,
      'planName', pl.name, 'status', p.status, 'amount', p.amount_minor, 'currency', p.currency,
      'periodEnd', p.period_end, 'reviewNote', p.review_note,
      'invoiceNumber', (select number from public.invoices where id = v_invoice))
    from public.payments p
    join public.workspaces w on w.id = p.workspace_id
    join public.profiles o on o.id = w.owner_id
    left join public.subscription_plans pl on pl.code = p.plan_code
   where p.id = p_payment_id);
end;
$$;

create function app.admin_billing_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  return (select jsonb_build_object(
      'markupPercent', markup_percent, 'taxLabel', tax_label, 'taxPercent', tax_percent,
      'pkrPerUsd', pkr_per_usd, 'annualMonthsCharged', annual_months_charged, 'graceDays', grace_days,
      'manualMethods', to_jsonb(manual_methods), 'manualInstructions', manual_instructions,
      'sellerDetails', seller_details, 'cardEnabled', card_enabled, 'costModel', cost_model,
      'updatedAt', updated_at,
      -- Measured AI cost over the last 30 days, to check the cost model against reality.
      'measuredAi', (select jsonb_build_object(
          'requests', count(*), 'avgCostUsd', coalesce(avg(cost_micros), 0) / 1000000.0)
        from public.ai_usage_events
       where outcome = 'success' and created_at > now() - interval '30 days'),
      'revenue30d', (select coalesce(jsonb_object_agg(currency, total), '{}'::jsonb)
        from (select currency, sum(amount_minor) as total from public.payments
               where status = 'succeeded' and verified_at > now() - interval '30 days'
               group by currency) r))
    from public.billing_settings where id);
end;
$$;

create function app.admin_update_billing_settings(p_settings jsonb, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
begin
  perform app_private.require_platform_admin();
  if coalesce(trim(p_reason), '') = '' then
    raise exception using errcode = '22023', message = 'REASON_REQUIRED';
  end if;
  select to_jsonb(b) - 'updated_at' - 'updated_by' into v_old from public.billing_settings b where id for update;
  update public.billing_settings
     set markup_percent = (p_settings ->> 'markupPercent')::numeric,
         tax_label = p_settings ->> 'taxLabel',
         tax_percent = (p_settings ->> 'taxPercent')::numeric,
         pkr_per_usd = (p_settings ->> 'pkrPerUsd')::numeric,
         annual_months_charged = (p_settings ->> 'annualMonthsCharged')::integer,
         grace_days = (p_settings ->> 'graceDays')::integer,
         manual_methods = array(select jsonb_array_elements_text(p_settings -> 'manualMethods')),
         manual_instructions = p_settings ->> 'manualInstructions',
         seller_details = p_settings ->> 'sellerDetails',
         card_enabled = (p_settings ->> 'cardEnabled')::boolean,
         cost_model = p_settings -> 'costModel',
         updated_by = auth.uid(), updated_at = now()
   where id;
  perform app_private.write_audit(null, 'admin.billing_settings_updated', 'billing', 'settings',
    jsonb_build_object('before', v_old, 'after', p_settings, 'reason', trim(p_reason)));
end;
$$;

-- -----------------------------------------------------------------------------
-- Paddle (called by the API as the service role, after verifying the webhook
-- signature). Webhooks are de-duplicated by event id.
-- -----------------------------------------------------------------------------
create function app_private.paddle_checkout_created(
  p_workspace_id uuid, p_plan_code text, p_interval text, p_transaction_id text, p_amount_minor bigint,
  p_user_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.payments (workspace_id, provider, provider_reference, idempotency_key, method,
                               amount_minor, subtotal_minor, currency, status, plan_code, billing_interval,
                               markup_percent, created_by)
  values (p_workspace_id, 'paddle', p_transaction_id, 'paddle:' || p_transaction_id, 'card',
          p_amount_minor, p_amount_minor, 'USD', 'pending', p_plan_code, p_interval,
          (select markup_percent from public.billing_settings where id), p_user_id)
  on conflict (provider, provider_reference) do nothing
  returning id into v_id;
  return v_id;
end;
$$;

-- Returns NULL when the event was already processed.
create function app_private.paddle_transaction_completed(
  p_event_id text, p_transaction_id text, p_subscription_id text, p_customer_id text,
  p_amount_minor bigint, p_tax_minor bigint, p_currency text, p_period_start timestamptz,
  p_period_end timestamptz, p_raw jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.payments;
  v_sub public.subscriptions;
  v_invoice uuid;
begin
  insert into public.processed_webhooks (provider, event_id) values ('paddle', p_event_id)
  on conflict do nothing;
  if not found then
    return null;
  end if;

  select * into v_pay from public.payments
   where provider = 'paddle' and provider_reference = p_transaction_id for update;
  if not found then
    -- A renewal: Paddle created the transaction; find the workspace by subscription.
    select * into v_sub from public.subscriptions where provider_subscription_id = p_subscription_id;
    if not found then
      raise exception using errcode = 'P0002', message = 'UNKNOWN_PADDLE_TRANSACTION';
    end if;
    insert into public.payments (workspace_id, provider, provider_reference, idempotency_key, method,
                                 amount_minor, subtotal_minor, tax_minor, currency, status, plan_code,
                                 billing_interval, raw_event)
    values (v_sub.workspace_id, 'paddle', p_transaction_id, 'paddle:' || p_transaction_id, 'card',
            p_amount_minor, p_amount_minor - coalesce(p_tax_minor, 0), coalesce(p_tax_minor, 0),
            p_currency, 'pending', v_sub.plan_code, v_sub.billing_interval, p_raw)
    returning * into v_pay;
  else
    update public.payments
       set amount_minor = p_amount_minor, subtotal_minor = p_amount_minor - coalesce(p_tax_minor, 0),
           tax_minor = coalesce(p_tax_minor, 0), tax_label = 'Tax (Paddle)', currency = p_currency,
           raw_event = p_raw, updated_at = now()
     where id = v_pay.id;
  end if;

  if p_subscription_id is not null then
    update public.subscriptions
       set provider_subscription_id = p_subscription_id,
           provider_customer_id = coalesce(p_customer_id, provider_customer_id)
     where workspace_id = v_pay.workspace_id;
  end if;
  v_invoice := app_private.activate_payment(v_pay.id, p_period_start, p_period_end);
  return jsonb_build_object('workspaceId', v_pay.workspace_id, 'paymentId', v_pay.id, 'invoiceId', v_invoice);
end;
$$;

-- Subscription lifecycle from Paddle. Returns false for duplicates or unknown subscriptions.
create function app_private.paddle_subscription_changed(
  p_event_id text, p_subscription_id text, p_status text, p_period_end timestamptz,
  p_cancel_at_period_end boolean
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_status text := case p_status
    when 'active' then 'active' when 'trialing' then 'trialing' when 'past_due' then 'past_due'
    when 'canceled' then 'canceled' when 'paused' then 'canceled' else null end;
begin
  if v_status is null then
    raise exception using errcode = '22023', message = 'UNKNOWN_PADDLE_STATUS';
  end if;
  insert into public.processed_webhooks (provider, event_id) values ('paddle', p_event_id)
  on conflict do nothing;
  if not found then
    return false;
  end if;
  update public.subscriptions
     set status = v_status,
         current_period_end = coalesce(p_period_end, current_period_end),
         cancel_at_period_end = coalesce(p_cancel_at_period_end, false),
         updated_at = now()
   where provider_subscription_id = p_subscription_id and billing_provider = 'paddle'
  returning workspace_id into v_ws;
  if v_ws is null then
    return false;
  end if;
  perform app_private.write_audit(v_ws, 'billing.subscription_' || v_status, 'subscription', p_subscription_id,
    jsonb_build_object('paddleStatus', p_status, 'periodEnd', p_period_end,
                       'cancelAtPeriodEnd', p_cancel_at_period_end));
  return true;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'app.billing_overview(uuid)',
    'app.submit_manual_payment(uuid, text, text, text, text, text, text, text)',
    'app.billing_invoice(uuid, uuid)',
    'app.admin_payments_page(jsonb)',
    'app.admin_review_payment(uuid, boolean, text)',
    'app.admin_billing_settings()',
    'app.admin_update_billing_settings(jsonb, text)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'app_private.effective_plan(uuid)',
    'app_private.plan_quote(text, text, text, boolean)',
    'app_private.paddle_checkout_created(uuid, text, text, text, bigint, uuid)',
    'app_private.paddle_transaction_completed(text, text, text, text, bigint, bigint, text, timestamptz, timestamptz, jsonb)',
    'app_private.paddle_subscription_changed(text, text, text, timestamptz, boolean)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Receipts for manual payments: private bucket, path "<workspace id>/<file>".
-- -----------------------------------------------------------------------------
do $do$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema not present; skipping payment-proofs bucket setup';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('payment-proofs', 'payment-proofs', false, 5242880,
          array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
                                 allowed_mime_types = excluded.allowed_mime_types;
  execute $p$
    create policy payment_proofs_upload on storage.objects for insert to authenticated
      with check (bucket_id = 'payment-proofs'
                  and split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$'
                  and app.has_permission(split_part(name, '/', 1)::uuid, 'workspace.billing.manage'))
  $p$;
  execute $p$
    create policy payment_proofs_read on storage.objects for select to authenticated
      using (bucket_id = 'payment-proofs'
             and (app.is_platform_admin()
                  or (split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$'
                      and app.has_permission(split_part(name, '/', 1)::uuid, 'workspace.billing.manage'))))
  $p$;
end;
$do$;
