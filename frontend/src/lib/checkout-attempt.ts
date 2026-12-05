export type CheckoutReceipt = { code: string; total: string };

type CheckoutAttempt = {
  requestId: string;
  receipt?: CheckoutReceipt;
};

export function readCheckoutAttempt(key: string): CheckoutAttempt | null {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;

  const attempt: CheckoutAttempt | null = JSON.parse(raw);
  if (!attempt || typeof attempt.requestId !== "string" ||
      (attempt.receipt && (typeof attempt.receipt.code !== "string" || typeof attempt.receipt.total !== "string"))) {
    throw new Error("No se pudo recuperar el intento de pedido guardado en este navegador.");
  }
  return attempt;
}

export async function submitCheckoutAttempt(
  key: string,
  submit: (requestId: string) => Promise<CheckoutReceipt>
): Promise<CheckoutReceipt> {
  async function submitOnce() {
    const attempt = readCheckoutAttempt(key) ?? { requestId: crypto.randomUUID() };
    if (attempt.receipt) return attempt.receipt;

    // Persist before the network request so a reload can reuse the same UUID.
    localStorage.setItem(key, JSON.stringify(attempt));
    const receipt = await submit(attempt.requestId);
    if (!receipt || typeof receipt.code !== "string" || typeof receipt.total !== "string") {
      throw new Error("No se recibió la confirmación del pedido. Reintenta para recuperar el mismo registro.");
    }
    try {
      localStorage.setItem(key, JSON.stringify({ ...attempt, receipt }));
    } catch {
      // The original UUID is enough to recover the receipt on a later retry.
    }
    return receipt;
  }

  return navigator.locks ? navigator.locks.request(key, submitOnce) : submitOnce();
}
