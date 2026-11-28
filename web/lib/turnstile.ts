// ---------------------------------------------------------------------------
// Cloudflare Turnstile server-side token verification
// ---------------------------------------------------------------------------

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

interface TurnstileResult {
  success: boolean;
  error?: string;
}

export async function verifyTurnstile(token: string): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    console.warn('TURNSTILE_SECRET_KEY not set — skipping verification');
    return { success: true };
  }

  try {
    const res = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret,
        response: token,
      }),
    });

    if (!res.ok) {
      return { success: false, error: 'Turnstile verification failed' };
    }

    const data = (await res.json()) as { success: boolean; 'error-codes'?: string[] };

    if (!data.success) {
      return {
        success: false,
        error: `Turnstile verification failed: ${(data['error-codes'] ?? []).join(', ')}`,
      };
    }

    return { success: true };
  } catch {
    return { success: false, error: 'Could not reach Turnstile verification service' };
  }
}
