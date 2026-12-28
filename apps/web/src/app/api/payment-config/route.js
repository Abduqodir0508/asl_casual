export const dynamic = 'force-dynamic';

/**
 * Returns public payment card details configured strictly via environment variables.
 * Never hardcoded in client UI components.
 */
export async function GET() {
  const cardNumber = String(
    process.env.PAYMENT_CARD_NUMBER || process.env.NEXT_PUBLIC_PAYMENT_CARD_NUMBER || ''
  ).trim();
  const cardHolder = String(
    process.env.PAYMENT_CARD_HOLDER || process.env.NEXT_PUBLIC_PAYMENT_CARD_HOLDER || ''
  ).trim();
  const bankName = String(
    process.env.PAYMENT_BANK_NAME || process.env.NEXT_PUBLIC_PAYMENT_BANK_NAME || ''
  ).trim();

  return Response.json({
    configured: Boolean(cardNumber),
    cardNumber,
    cardHolder,
    bankName,
  });
}
