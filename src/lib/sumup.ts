// Client minimal pour l'API SumUp (paiement en ligne des réservations via
// Hosted Checkout — page de paiement hébergée par SumUp, carte bancaire et
// portefeuilles comme Apple Pay/Google Pay si activés sur le compte).
// Doc : https://developer.sumup.com/api/checkouts/

const SUMUP_API_BASE = "https://api.sumup.com/v0.1";

function apiKey(): string {
  const key = process.env.SUMUP_API_KEY;
  if (!key) throw new Error("SUMUP_API_KEY n'est pas configurée.");
  return key;
}

function merchantCode(): string {
  const code = process.env.SUMUP_MERCHANT_CODE;
  if (!code) throw new Error("SUMUP_MERCHANT_CODE n'est pas configurée.");
  return code;
}

export type SumupCheckoutStatus = "PENDING" | "PAID" | "FAILED" | "EXPIRED";

export type SumupCheckout = {
  id: string;
  status: SumupCheckoutStatus;
  checkout_reference: string;
  amount: number;
  currency: string;
  hosted_checkout_url?: string;
};

async function sumupFetch(path: string, init?: RequestInit): Promise<SumupCheckout> {
  const res = await fetch(`${SUMUP_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const body = await res.text();
  if (!res.ok) {
    throw new Error(`SumUp API ${res.status} sur ${path} : ${body}`);
  }
  return body ? JSON.parse(body) : ({} as SumupCheckout);
}

/**
 * Crée une session de paiement hébergée pour une réservation.
 * - redirectUrl : où le navigateur du membre revient après paiement.
 * - returnUrl : webhook appelé par SumUp côté serveur (statut à jour même si
 *   le membre ferme l'onglet avant la redirection).
 */
export async function createCheckout(params: {
  reference: string;
  amount: number;
  description: string;
  redirectUrl: string;
  returnUrl: string;
}): Promise<SumupCheckout> {
  return sumupFetch("/checkouts", {
    method: "POST",
    body: JSON.stringify({
      checkout_reference: params.reference,
      amount: Math.round(params.amount * 100) / 100,
      currency: "EUR",
      merchant_code: merchantCode(),
      description: params.description,
      redirect_url: params.redirectUrl,
      return_url: params.returnUrl,
      hosted_checkout: { enabled: true },
    }),
  });
}

/** Récupère le statut réel et à jour d'une session de paiement SumUp. */
export async function getCheckout(checkoutId: string): Promise<SumupCheckout> {
  return sumupFetch(`/checkouts/${checkoutId}`);
}
