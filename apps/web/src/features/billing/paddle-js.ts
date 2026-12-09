/**
 * Loads Paddle.js on demand. Only Paddle's own checkout (in its iframe) ever sees
 * card details; TaskForge receives the result through a signed webhook.
 */
interface PaddleEvent {
  name?: string;
}

interface PaddleJs {
  Environment: { set: (env: string) => void };
  Initialize: (options: { token: string; eventCallback?: (event: PaddleEvent) => void }) => void;
  Checkout: { open: (options: { transactionId: string }) => void };
}

declare global {
  interface Window {
    Paddle?: PaddleJs;
  }
}

const SRC = 'https://cdn.paddle.com/paddle/v2/paddle.js';
let ready: Promise<PaddleJs> | null = null;
let listener: ((event: PaddleEvent) => void) | null = null;

function loadScript(): Promise<PaddleJs> {
  return new Promise((resolve, reject) => {
    if (window.Paddle) {
      resolve(window.Paddle);
      return;
    }
    const script = document.createElement('script');
    script.src = SRC;
    script.async = true;
    script.onload = () => {
      if (window.Paddle) resolve(window.Paddle);
      else reject(new Error('Paddle did not load'));
    };
    script.onerror = () => {
      reject(new Error('Could not load the card checkout. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });
}

/** Opens Paddle's checkout for a transaction the API created. */
export async function openPaddleCheckout(options: {
  token: string;
  environment: 'sandbox' | 'production';
  transactionId: string;
  onEvent: (event: PaddleEvent) => void;
}): Promise<void> {
  listener = options.onEvent;
  ready ??= loadScript().then((paddle) => {
    if (options.environment === 'sandbox') paddle.Environment.set('sandbox');
    paddle.Initialize({
      token: options.token,
      eventCallback: (event) => listener?.(event),
    });
    return paddle;
  });
  try {
    const paddle = await ready;
    paddle.Checkout.open({ transactionId: options.transactionId });
  } catch (err) {
    ready = null;
    throw err;
  }
}
