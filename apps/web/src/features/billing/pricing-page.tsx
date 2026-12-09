import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { Logo } from '@/components/brand';
import { PublicPricing } from './public-pricing';

const FAQ = [
  {
    q: 'How can I pay?',
    a: 'By card through Paddle, our payment provider, where it is switched on. You can also pay by bank transfer, JazzCash or Easypaisa: send the amount, enter the transaction reference and attach the receipt, and your plan starts once we have checked the payment.',
  },
  {
    q: 'What happens when a paid period ends?',
    a: 'You get a few days of grace to renew. After that the workspace moves to the Free plan limits. Nothing is deleted: projects, tasks and files stay, and you can add more again after upgrading.',
  },
  {
    q: 'Do yearly plans cost less?',
    a: 'Yes. Paying yearly costs less than twelve monthly payments; the saving is shown on the Yearly switch above.',
  },
  {
    q: 'Do I get an invoice?',
    a: 'Every confirmed payment creates a numbered invoice you can download as a PDF from the Plan & usage page of your workspace.',
  },
];

export function PricingPage() {
  return (
    <div className="min-h-full bg-surface">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5">
          <Link to="/" aria-label="TaskForge home">
            <Logo />
          </Link>
          <Link
            to="/"
            className="ml-auto inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
          >
            <ArrowLeft className="size-4" aria-hidden /> Home
          </Link>
          <Link
            to="/sign-in"
            className="rounded-lg px-3 py-2 text-sm font-medium text-fg-muted hover:text-fg"
          >
            Sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-16">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <h1 className="text-4xl font-semibold tracking-tight">Pricing</h1>
          <p className="mt-4 text-lg text-fg-muted">
            One price per workspace, not per person. Start free and upgrade when your team needs
            more.
          </p>
        </div>
        <PublicPricing />
        <section aria-labelledby="pricing-faq" className="mx-auto mt-20 max-w-3xl">
          <h2 id="pricing-faq" className="mb-6 text-2xl font-semibold tracking-tight">
            Payments and billing
          </h2>
          <dl className="divide-y divide-border rounded-2xl border border-border bg-surface-raised">
            {FAQ.map((f) => (
              <div key={f.q} className="p-5">
                <dt className="font-medium">{f.q}</dt>
                <dd className="mt-2 text-fg-muted">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
  );
}
