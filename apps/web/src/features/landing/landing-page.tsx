import { DEFAULT_PLANS, type Entitlements } from '@taskforge/shared';
import {
  ArrowRight,
  BarChart3,
  Bot,
  CalendarRange,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Columns3,
  FileUp,
  History,
  KeyRound,
  Lock,
  Menu as MenuIcon,
  MessageSquareText,
  Paperclip,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { Accordion } from 'radix-ui';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatBytes, formatLimit, formatPrice, usePlans, type Plan } from '@/lib/plans';
import { useReveal } from '@/lib/reveal';
import { cn } from '@/lib/utils';

const SIGN_UP = '/sign-up?next=%2Fnew';
const SALES_EMAIL: string | undefined = import.meta.env.VITE_SALES_EMAIL;

const NAV = [
  { href: '#features', label: 'Features' },
  { href: '#ai', label: 'AI assistant' },
  { href: '#how', label: 'How it works' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
];

function currentYear(): number {
  return new Date().getFullYear();
}

function delay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

function Logo({ light }: { light?: boolean }) {
  return (
    <span className={cn('flex items-center gap-2 text-lg font-semibold', light && 'text-white')}>
      <span className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-[var(--shadow-glow)]">
        <CheckSquare className="size-4" aria-hidden />
      </span>
      TaskForge
    </span>
  );
}

function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 transition-all duration-300',
        scrolled
          ? 'border-b border-border/70 bg-surface/80 shadow-sm backdrop-blur-xl'
          : 'bg-transparent',
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link to="/" aria-label="TaskForge home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="rounded-lg px-3 py-2 text-sm text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <Link
            to="/sign-in"
            className="rounded-lg px-3 py-2 text-sm font-medium text-fg-muted hover:text-fg"
          >
            Sign in
          </Link>
          <Link
            to={SIGN_UP}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-brand-500 to-brand-600 px-4 py-2 text-sm font-medium text-white shadow-[var(--shadow-glow)] transition-transform hover:-translate-y-0.5"
          >
            Get started free <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <button
          type="button"
          className="ml-auto rounded-lg p-2 md:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => {
            setOpen((o) => !o);
          }}
        >
          {open ? (
            <X className="size-5" aria-hidden />
          ) : (
            <MenuIcon className="size-5" aria-hidden />
          )}
        </button>
      </div>
      {open ? (
        <div className="animate-fade-in border-t border-border bg-surface px-5 pb-5 md:hidden">
          <nav aria-label="Mobile" className="flex flex-col py-2">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => {
                  setOpen(false);
                }}
                className="rounded-lg px-2 py-2.5 text-sm"
              >
                {n.label}
              </a>
            ))}
          </nav>
          <div className="flex gap-2">
            <Link
              to="/sign-in"
              className="flex-1 rounded-lg border border-border py-2 text-center text-sm font-medium"
            >
              Sign in
            </Link>
            <Link
              to={SIGN_UP}
              className="flex-1 rounded-lg bg-brand-600 py-2 text-center text-sm font-medium text-white"
            >
              Get started
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}

/** An illustrative, animated miniature of the board (not live data). */
function ProductPreview() {
  const columns = [
    {
      name: 'To Do',
      color: '#3b82f6',
      cards: [
        { t: 'Write onboarding emails', p: '#f59e0b', tag: 'content' },
        { t: 'Plan Q3 roadmap', p: '#94a3b8', tag: 'planning' },
      ],
    },
    {
      name: 'In Progress',
      color: '#8b5cf6',
      cards: [
        { t: 'Checkout redesign', p: '#ef4444', tag: 'design' },
        { t: 'Fix login redirect', p: '#f97316', tag: 'bug' },
      ],
    },
    {
      name: 'Done',
      color: '#16a34a',
      cards: [{ t: 'Pricing page copy', p: '#22c55e', tag: 'web' }],
    },
  ];
  return (
    <div className="relative" aria-label="Illustration of a TaskForge board" role="img">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-400/30 via-accent-500/20 to-transparent blur-2xl" />
      <div className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-[var(--shadow-lift)]">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
          <span className="ml-3 flex items-center gap-2 text-xs font-medium text-fg-muted">
            <span className="flex size-5 items-center justify-center rounded-md bg-[#10b98122] text-[#10b981]">
              <Sparkles className="size-3" aria-hidden />
            </span>
            Mobile App · Sprint 4
          </span>
          <span className="ml-auto hidden rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-medium text-brand-700 sm:inline dark:bg-brand-500/15 dark:text-brand-100">
            6 days left
          </span>
        </div>
        <div className="grid grid-cols-3 gap-3 bg-surface-muted/60 p-4">
          {columns.map((col, ci) => (
            <div key={col.name} className="min-w-0 rounded-xl bg-surface-muted p-2">
              <div className="mb-2 h-1 rounded-full" style={{ backgroundColor: col.color }} />
              <p className="mb-2 px-1 text-[11px] font-semibold">
                {col.name} <span className="font-normal text-fg-muted">{col.cards.length}</span>
              </p>
              <div className="space-y-2">
                {col.cards.map((c, i) => (
                  <div
                    key={c.t}
                    className={cn(
                      'relative overflow-hidden rounded-lg border border-border bg-surface-raised p-2 text-[11px] shadow-xs',
                      ci === 1 && i === 0 && 'animate-float',
                    )}
                  >
                    <span
                      className="absolute inset-y-0 left-0 w-1"
                      style={{ backgroundColor: c.p }}
                    />
                    <p className="truncate pl-1 font-medium">{c.t}</p>
                    <div className="mt-1.5 flex items-center justify-between pl-1">
                      <span className="rounded-full bg-brand-50 px-1.5 text-[9px] text-brand-700 dark:bg-brand-500/15 dark:text-brand-100">
                        {c.tag}
                      </span>
                      <span className="size-4 rounded-full bg-gradient-to-br from-brand-300 to-accent-500" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div
        className="absolute -right-4 -bottom-8 hidden w-64 animate-float rounded-2xl border border-border bg-surface-raised p-3 text-xs shadow-[var(--shadow-lift)] sm:block"
        style={{ animationDelay: '-3s' }}
      >
        <p className="mb-2 flex items-center gap-1.5 font-semibold">
          <span className="flex size-5 items-center justify-center rounded-md bg-gradient-to-br from-brand-500 to-accent-500 text-white">
            <Bot className="size-3" aria-hidden />
          </span>
          AI assistant
        </p>
        <p className="text-fg-muted">
          I drafted 4 subtasks for “Checkout redesign”. Review before adding?
        </p>
        <div className="mt-2 flex gap-1.5">
          <span className="rounded-md bg-brand-600 px-2 py-1 text-[10px] font-medium text-white">
            Review
          </span>
          <span className="rounded-md border border-border px-2 py-1 text-[10px]">Dismiss</span>
        </div>
      </div>
    </div>
  );
}

const FEATURES: { icon: typeof Columns3; title: string; text: string }[] = [
  {
    icon: Columns3,
    title: 'Boards your way',
    text: 'Kanban, Scrum, bug tracking or a simple to-do. Each project picks its own columns, swimlanes, WIP limits and card details.',
  },
  {
    icon: CalendarRange,
    title: 'Sprints & backlog',
    text: 'Plan sprints with goals and dates, drag work in from the backlog, and carry unfinished tasks over when a sprint ends.',
  },
  {
    icon: Bot,
    title: 'AI on every task',
    text: 'Explain a task, draft steps, subtasks or test cases. Suggestions are only applied after you review and confirm them.',
  },
  {
    icon: CheckCircle2,
    title: 'Resolve, then complete',
    text: 'Capture what was done, the root cause and how it was tested. Add reviewer approval when your team needs it.',
  },
  {
    icon: History,
    title: 'Complete history',
    text: 'Every change is recorded with who and when. Restore any earlier description in one click.',
  },
  {
    icon: Paperclip,
    title: 'Files where work happens',
    text: 'Attach documents, images and spreadsheets to tasks. Files stay private to people who can see the task.',
  },
  {
    icon: BarChart3,
    title: 'Dashboards',
    text: 'Open and overdue work, workload by person, progress per project and created-vs-completed trends.',
  },
  {
    icon: FileUp,
    title: 'Import & export',
    text: 'Bring tasks in from a spreadsheet with column matching and validation. Export any project to CSV.',
  },
  {
    icon: Users,
    title: 'Roles & permissions',
    text: 'Owners, admins, project managers, members and guests, each seeing and doing exactly what they should.',
  },
];

const STEPS = [
  {
    icon: Sparkles,
    title: 'Create your workspace',
    text: 'Name it, choose how your team works, and you are in. No credit card needed.',
  },
  {
    icon: Users,
    title: 'Invite your team',
    text: 'Send invitations by email or share a link. Choose a role for each person.',
  },
  {
    icon: Workflow,
    title: 'Plan, track and ship',
    text: 'Create projects from templates, plan sprints and let the AI assistant help with the details.',
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Is there a free plan?',
    a: 'Yes. The Free plan is for small teams getting started and includes a monthly AI allowance. Upgrade any time from the Plan & usage page; nothing you create is lost when you change plans.',
  },
  {
    q: 'Does the AI change my tasks on its own?',
    a: 'No. The assistant only suggests. Subtasks, checklists, comments or a new description are applied only after you open the preview and confirm, and the activity log records that the change came from AI.',
  },
  {
    q: 'What can the AI see?',
    a: 'Only what you can see in that task: its details, comments, checklist and history. It never sees other workspaces or private projects you are not part of.',
  },
  {
    q: 'Can different teams work differently?',
    a: 'Yes. Every project has its own board settings: Kanban or Scrum, which columns are shown, swimlanes, WIP limits and which details appear on cards.',
  },
  {
    q: 'How is our data protected?',
    a: 'Every workspace is isolated at the database level, files are private and served through short-lived links, important actions are written to a tamper-evident audit log, and AI provider keys never reach the browser.',
  },
  {
    q: 'Can we bring our existing tasks?',
    a: 'Yes. Import a CSV exported from a spreadsheet or another tool. Columns are matched automatically, every row is checked first, and nothing is created until the whole file is valid.',
  },
];

function planHighlights(e: Entitlements): string[] {
  return [
    `${formatLimit(e.maxMembers)} seats`,
    `${formatLimit(e.maxProjects)} projects`,
    `${formatLimit(e.aiRequestsPerMonth)} AI requests / month`,
    `${formatBytes(e.storageBytes)} file storage`,
    e.activityRetentionDays === null
      ? 'Unlimited history'
      : `${e.activityRetentionDays} days of history`,
    ...(e.customRoles ? ['Custom roles'] : []),
    ...(e.prioritySupport ? ['Priority support'] : []),
  ];
}

function Pricing() {
  const plans = usePlans();
  const list: Plan[] =
    plans.data && plans.data.length > 0 ? plans.data : Object.values(DEFAULT_PLANS);
  const featured = 'professional';
  return (
    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
      {list.map((p, i) => {
        const hot = p.code === featured;
        return (
          <div
            key={p.code}
            data-reveal
            style={delay(i * 80)}
            className={cn(
              'relative flex flex-col rounded-2xl border bg-surface-raised p-6 transition-transform duration-300 hover:-translate-y-1',
              hot
                ? 'border-brand-500 shadow-[var(--shadow-glow)]'
                : 'border-border shadow-[var(--shadow-soft)]',
            )}
          >
            {hot ? (
              <span className="absolute -top-3 left-6 rounded-full bg-gradient-to-r from-brand-600 to-accent-500 px-3 py-1 text-xs font-medium text-white">
                Most popular
              </span>
            ) : null}
            <h3 className="font-semibold">{p.name}</h3>
            <p className="mt-3 flex items-baseline gap-1">
              <span className="text-4xl font-semibold tracking-tight">
                {formatPrice(p.monthlyPriceUsdCents)}
              </span>
              {p.monthlyPriceUsdCents ? (
                <span className="text-sm text-fg-muted">/ workspace / month</span>
              ) : null}
            </p>
            <ul className="mt-5 flex-1 space-y-2.5 text-sm">
              {planHighlights(p.entitlements).map((h) => (
                <li key={h} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                  {h}
                </li>
              ))}
            </ul>
            {p.monthlyPriceUsdCents === null && SALES_EMAIL ? (
              <a
                href={`mailto:${SALES_EMAIL}?subject=${encodeURIComponent('TaskForge Enterprise')}`}
                className="mt-6 rounded-lg border border-border py-2.5 text-center text-sm font-medium transition-colors hover:border-brand-300 hover:bg-surface-muted"
              >
                Contact us
              </a>
            ) : (
              <Link
                to={SIGN_UP}
                className={cn(
                  'mt-6 rounded-lg py-2.5 text-center text-sm font-medium transition-colors',
                  hot
                    ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white hover:to-brand-700'
                    : 'border border-border hover:border-brand-300 hover:bg-surface-muted',
                )}
              >
                {p.monthlyPriceUsdCents === 0 ? 'Start free' : 'Get started'}
              </Link>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Scripted, looping chat that illustrates how the assistant works (not a live model). */
function AiDemo() {
  const reply =
    'Here is a plan:\n1. Reproduce on Safari\n2. Check the SSO callback URL\n3. Add a regression test';
  const [chars, setChars] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const el = ref.current;
    if (!el) return;
    const start = () => {
      clearInterval(timer);
      setChars(0);
      timer = setInterval(() => {
        setChars((c) => {
          if (c >= reply.length + 60) return 0;
          return c + 1;
        });
      }, 35);
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) start();
      else clearInterval(timer);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearInterval(timer);
    };
  }, [reply.length]);
  const shown = reply.slice(0, Math.min(chars, reply.length));
  const done = chars >= reply.length;
  return (
    <div
      ref={ref}
      className="rounded-2xl border border-border bg-surface-raised p-5 shadow-[var(--shadow-lift)]"
      role="img"
      aria-label="Illustration of the AI assistant suggesting a plan"
    >
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
        <span className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-accent-500 text-white">
          <Bot className="size-4" aria-hidden />
        </span>
        AI assistant
        <span className="ml-auto rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-medium text-success">
          sees only this task
        </span>
      </div>
      <div className="ml-10 rounded-2xl rounded-tr-sm bg-gradient-to-br from-brand-500 to-brand-600 px-4 py-2.5 text-sm text-white">
        How should I fix the login redirect loop?
      </div>
      <div className="mt-3 flex gap-2">
        <span className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-muted">
          <Bot className="size-4 text-brand-600" aria-hidden />
        </span>
        <div className="min-h-24 flex-1 rounded-2xl rounded-tl-sm bg-surface-muted px-4 py-2.5 text-sm whitespace-pre-line">
          {shown}
          {!done ? (
            <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-blink bg-brand-500" />
          ) : null}
        </div>
      </div>
      <div
        className={cn(
          'mt-3 ml-9 flex items-center gap-2 rounded-xl border border-brand-500/30 bg-brand-50/60 p-2.5 text-sm transition-opacity duration-500 dark:bg-brand-500/10',
          done ? 'opacity-100' : 'opacity-0',
        )}
      >
        <Sparkles className="size-4 text-brand-600" aria-hidden />
        <span className="flex-1 font-medium">Add 3 checklist items</span>
        <span className="rounded-md bg-brand-600 px-2 py-1 text-xs font-medium text-white">
          Review
        </span>
      </div>
    </div>
  );
}

function SectionTitle({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: ReactNode;
  text?: string;
}) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center" data-reveal>
      <p className="mb-3 text-sm font-semibold tracking-wide text-brand-600 uppercase">{eyebrow}</p>
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {text ? <p className="mt-4 text-lg text-fg-muted">{text}</p> : null}
    </div>
  );
}

export function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  return (
    <div ref={root} className="min-h-full overflow-x-clip bg-surface">
      <Header />

      {/* Hero */}
      <section className="relative pt-32 pb-24 sm:pt-40">
        <div className="bg-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black_40%,transparent_75%)]" />
        <div className="absolute top-20 left-1/2 -z-10 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-brand-400/30 to-accent-500/25 blur-3xl" />
        <div className="mx-auto grid max-w-6xl items-center gap-16 px-5 lg:grid-cols-[1.05fr_1fr]">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50/80 px-3 py-1 text-xs font-medium text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-100">
              <Sparkles className="size-3.5" aria-hidden /> Projects, sprints and an AI assistant in
              one place
            </span>
            <h1 className="mt-6 text-4xl leading-[1.08] font-semibold tracking-tight sm:text-6xl">
              Plan, track and finish work <span className="text-gradient">together</span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-fg-muted">
              TaskForge gives every team a board that fits how they work, a clear path from
              “resolved” to “done”, and an AI assistant on every task that helps without ever acting
              on its own.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to={SIGN_UP}
                className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-6 py-3 text-base font-medium text-white shadow-[var(--shadow-glow)] transition-transform hover:-translate-y-0.5"
              >
                Create your workspace
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-raised px-6 py-3 text-base font-medium shadow-xs hover:border-brand-300"
              >
                See what’s inside
              </a>
            </div>
            <p className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-fg-muted">
              {['Free plan, no card needed', 'Set up in a minute', 'Your data stays private'].map(
                (t) => (
                  <span key={t} className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-4 text-success" aria-hidden /> {t}
                  </span>
                ),
              )}
            </p>
          </div>
          <div className="animate-fade-up [animation-delay:150ms]">
            <ProductPreview />
          </div>
        </div>
      </section>

      {/* The idea */}
      <section className="border-y border-border bg-surface-raised py-20">
        <div className="mx-auto max-w-6xl px-5">
          <SectionTitle
            eyebrow="The idea"
            title="Less chasing. More finishing."
            text="Most task tools stop at moving cards. TaskForge helps teams agree on what “done” means, keeps the full story of every task, and puts a careful assistant next to the work."
          />
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Columns3,
                title: 'One tool, many ways of working',
                text: 'Marketing runs Kanban, engineering runs sprints, support triages bugs, all in the same workspace with boards that fit each team.',
              },
              {
                icon: CheckCircle2,
                title: 'Done means done',
                text: 'Resolving a task records what changed and how it was tested. Completing it can require a reviewer, so nothing slips through.',
              },
              {
                icon: MessageSquareText,
                title: 'Help that asks first',
                text: 'The assistant explains, plans and drafts, then waits for you. Every accepted suggestion is labelled in the history.',
              },
            ].map((c, i) => (
              <div
                key={c.title}
                data-reveal
                style={delay(i * 100)}
                className="rounded-2xl border border-border bg-surface p-6"
              >
                <c.icon className="size-8 text-brand-600" aria-hidden />
                <h3 className="mt-4 text-lg font-semibold">{c.title}</h3>
                <p className="mt-2 text-fg-muted">{c.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 py-24">
        <div className="mx-auto max-w-6xl px-5">
          <SectionTitle
            eyebrow="Features"
            title="Everything a team needs to ship"
            text="From the first idea to the final review, in one calm place."
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <div
                key={f.title}
                data-reveal
                style={delay((i % 3) * 90)}
                className="group rounded-2xl border border-border bg-surface-raised p-6 shadow-[var(--shadow-soft)] transition-all duration-300 hover:-translate-y-1 hover:border-brand-300 hover:shadow-[var(--shadow-lift)]"
              >
                <span className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-brand-100 text-brand-600 transition-colors group-hover:from-brand-500 group-hover:to-accent-500 group-hover:text-white dark:from-brand-500/15 dark:to-brand-500/5">
                  <f.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg-muted">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI */}
      <section
        id="ai"
        className="scroll-mt-20 bg-gradient-to-b from-brand-50/60 to-surface py-24 dark:from-brand-500/5"
      >
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 lg:grid-cols-2">
          <div data-reveal>
            <p className="mb-3 text-sm font-semibold tracking-wide text-brand-600 uppercase">
              AI assistant
            </p>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              An assistant that knows the task, and asks before it acts
            </h2>
            <ul className="mt-8 space-y-5">
              {[
                {
                  icon: Sparkles,
                  t: 'One-click help',
                  d: 'Explain a task, create implementation steps, subtasks, a checklist or test cases, review your work or write resolution notes.',
                },
                {
                  icon: Lock,
                  t: 'Sees only what you can',
                  d: 'Context comes from the task you are viewing and your own permissions. Private conversations stay private.',
                },
                {
                  icon: ShieldCheck,
                  t: 'You stay in control',
                  d: 'Nothing changes until you review and confirm. Status, permissions and deletions are never touched by AI.',
                },
              ].map((x) => (
                <li key={x.t} className="flex gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-raised text-brand-600 shadow-[var(--shadow-soft)]">
                    <x.icon className="size-5" aria-hidden />
                  </span>
                  <span>
                    <span className="font-semibold">{x.t}</span>
                    <span className="mt-1 block text-fg-muted">{x.d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div data-reveal style={delay(120)}>
            <AiDemo />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 py-24">
        <div className="mx-auto max-w-5xl px-5">
          <SectionTitle eyebrow="How it works" title="Up and running in three steps" />
          <ol className="relative grid gap-8 md:grid-cols-3">
            <span
              aria-hidden
              className="absolute top-7 right-[16%] left-[16%] hidden h-0.5 bg-gradient-to-r from-brand-300 via-accent-500/60 to-brand-300 md:block"
            />
            {STEPS.map((s, i) => (
              <li key={s.title} data-reveal style={delay(i * 140)} className="relative text-center">
                <span className="relative mx-auto flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-[var(--shadow-glow)]">
                  <s.icon className="size-6" aria-hidden />
                  <span className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-surface-raised text-xs font-semibold text-brand-700 shadow">
                    {i + 1}
                  </span>
                </span>
                <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-fg-muted">{s.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12 text-center" data-reveal>
            <Link
              to={SIGN_UP}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-6 py-3 font-medium text-white shadow-[var(--shadow-glow)] transition-transform hover:-translate-y-0.5"
            >
              Create your workspace <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 border-y border-border bg-surface-raised py-24">
        <div className="mx-auto max-w-6xl px-5">
          <SectionTitle
            eyebrow="Pricing"
            title="Simple pricing per workspace"
            text="Start free. Upgrade when your team grows. Downgrading never deletes your data."
          />
          <Pricing />
        </div>
      </section>

      {/* Security */}
      <section className="py-24">
        <div className="mx-auto max-w-6xl px-5">
          <SectionTitle eyebrow="Trust" title="Built to keep your work safe" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Lock,
                t: 'Isolated workspaces',
                d: 'Every query is checked against your workspace and role in the database itself.',
              },
              {
                icon: History,
                t: 'Tamper-evident audit log',
                d: 'Security events are chained so any edit to the log can be detected.',
              },
              {
                icon: KeyRound,
                t: 'Keys stay on the server',
                d: 'AI provider keys are never sent to browsers or stored with your data.',
              },
              {
                icon: Upload,
                t: 'Private files',
                d: 'Attachments are only reachable by people who can see the task, through short-lived links.',
              },
            ].map((x, i) => (
              <div
                key={x.t}
                data-reveal
                style={delay(i * 80)}
                className="rounded-2xl border border-border bg-surface-raised p-6"
              >
                <x.icon className="size-6 text-brand-600" aria-hidden />
                <h3 className="mt-3 font-semibold">{x.t}</h3>
                <p className="mt-1.5 text-sm text-fg-muted">{x.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 pb-24">
        <div className="mx-auto max-w-3xl px-5">
          <SectionTitle eyebrow="FAQ" title="Questions, answered" />
          <Accordion.Root type="single" collapsible className="space-y-3" data-reveal>
            {FAQ.map((f) => (
              <Accordion.Item
                key={f.q}
                value={f.q}
                className="overflow-hidden rounded-2xl border border-border bg-surface-raised"
              >
                <Accordion.Header>
                  <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium hover:text-brand-700">
                    {f.q}
                    <ChevronDown
                      className="size-4 shrink-0 text-fg-muted transition-transform duration-200 group-data-[state=open]:rotate-180"
                      aria-hidden
                    />
                  </Accordion.Trigger>
                </Accordion.Header>
                <Accordion.Content className="px-5 pb-4 text-fg-muted data-[state=open]:animate-fade-in">
                  {f.a}
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion.Root>
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-5 pb-24">
        <div
          data-reveal
          className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-accent-600 px-8 py-16 text-center text-white shadow-[var(--shadow-lift)]"
        >
          <div className="bg-grid absolute inset-0 opacity-20" aria-hidden />
          <div
            className="absolute -top-20 -right-20 size-72 rounded-full bg-white/10 blur-2xl"
            aria-hidden
          />
          <h2 className="relative text-3xl font-semibold tracking-tight sm:text-4xl">
            Ready to get your team moving?
          </h2>
          <p className="relative mx-auto mt-4 max-w-xl text-lg text-white/85">
            Create a workspace, invite your team and start your first project in minutes.
          </p>
          <Link
            to={SIGN_UP}
            className="relative mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 font-medium text-brand-700 shadow-lg transition-transform hover:-translate-y-0.5"
          >
            Create your free workspace <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>

      <footer className="border-t border-border py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-sm text-fg-muted sm:flex-row">
          <Logo />
          <nav aria-label="Footer" className="flex flex-wrap gap-5">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="hover:text-fg">
                {n.label}
              </a>
            ))}
            <Link to="/sign-in" className="hover:text-fg">
              Sign in
            </Link>
          </nav>
          <p>© {currentYear()} TaskForge</p>
        </div>
      </footer>
    </div>
  );
}
