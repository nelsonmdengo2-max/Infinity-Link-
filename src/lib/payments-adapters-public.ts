// Client-safe payment adapter list (no server-only imports).
export const PUBLIC_ADAPTERS = [
  {
    code: "mpesa-sim",
    name: "M-Pesa (Simulated)",
    method: "MOBILE_MONEY",
    instructions: "Enter your Vodacom M-Pesa PIN on the prompt sent to your phone. (MVP simulation — no real charge.)",
  },
  {
    code: "mixx-sim",
    name: "Mixx by Yas / Tigo Pesa (Simulated)",
    method: "MOBILE_MONEY",
    instructions: "Approve the payment request on your Mixx by Yas wallet. (MVP simulation.)",
  },
  {
    code: "card-sim",
    name: "Card (Visa/Mastercard — Simulated)",
    method: "CARD",
    instructions: "3-D Secure verification is simulated for the MVP build.",
  },
];
