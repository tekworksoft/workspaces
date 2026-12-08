// Checks that OPENAI_API_KEY works, without printing the key.
// Usage (from the repository root):
//   node --env-file=apps/api/.env apps/api/scripts/check-openai.mjs [model]
const key = process.env.OPENAI_API_KEY?.trim();
const model = process.argv[2] ?? 'gpt-4.1-mini';

if (!key) {
  console.log('OPENAI_API_KEY is not set in apps/api/.env');
  process.exit(1);
}
console.log(
  `Key found (${key.length} characters, starts with "${key.slice(0, 3)}..."). Asking ${model}...`,
);
if (/^["']|["']$|\s/.test(process.env.OPENAI_API_KEY ?? '')) {
  console.log('Warning: the key contains quotes or spaces. Remove them in apps/api/.env.');
}

const res = await fetch('https://api.openai.com/v1/chat/completions', {
  method: 'POST',
  headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    model,
    max_completion_tokens: 20,
    messages: [{ role: 'user', content: 'Reply with the single word: ready' }],
  }),
}).catch((err) => {
  console.log(
    `Could not reach api.openai.com: ${err.message}. Check your internet connection or firewall.`,
  );
  process.exit(1);
});

const body = await res.json().catch(() => ({}));
if (res.ok) {
  console.log(
    `OK: ${model} answered "${body.choices?.[0]?.message?.content ?? ''}". Your key works.`,
  );
} else {
  console.log(
    `OpenAI refused the request (${res.status}): ${body.error?.message ?? JSON.stringify(body)}`,
  );
  const code = body.error?.code ?? body.error?.type;
  if (code === 'insufficient_quota') {
    console.log(
      '=> Your OpenAI account has no credit. Add a payment method and credit at platform.openai.com → Billing.',
    );
  } else if (res.status === 401) {
    console.log(
      '=> The key is wrong or revoked. Create a new one at platform.openai.com → API keys.',
    );
  } else if (code === 'model_not_found') {
    console.log(
      '=> Your account cannot use this model. Try: node --env-file=apps/api/.env apps/api/scripts/check-openai.mjs gpt-4o-mini',
    );
  }
}
