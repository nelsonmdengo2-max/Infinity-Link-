"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart, MessageCircle } from "lucide-react";

export function AddToCartButtons({ productId, slug, inStock, loggedIn }: { productId: string; slug: string; inStock: boolean; loggedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function add(goCheckout: boolean) {
    if (!loggedIn) { router.push(`/login?next=${encodeURIComponent(`/product/${slug}`)}`); return; }
    setBusy(true);
    const res = await fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId, qty: 1 }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setMsg(data.error ?? "Failed"); return; }
    if (goCheckout) router.push("/checkout");
    else { setMsg("Added to cart ✓"); router.refresh(); setTimeout(() => setMsg(null), 2500); }
  }

  return (
    <div className="mt-5 flex flex-wrap gap-2 items-center">
      <button className="btn-il btn-primary px-6 py-3 text-base" disabled={!inStock || busy} onClick={() => add(false)}>
        <ShoppingCart size={18} /> Add to cart
      </button>
      <button className="btn-il btn-accent px-6 py-3 text-base" disabled={!inStock || busy} onClick={() => add(true)}>
        Buy now
      </button>
      {msg && <span className="text-sm font-semibold text-teal-600">{msg}</span>}
    </div>
  );
}

export function ContactVendorButton({ vendorUserId, productName, loggedIn }: { vendorUserId: string; productName: string; loggedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function openChat() {
    if (!loggedIn) { router.push("/login?next=/messages"); return; }
    setBusy(true);
    const res = await fetch("/api/messages", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toUserId: vendorUserId, body: `Hello, I'm interested in "${productName}". Is it available?`, contextType: "PRODUCT", subject: productName }),
    });
    setBusy(false);
    if (!res.ok) return;
    const data = await res.json();
    router.push(`/messages?c=${data.conversationId}`);
  }

  return (
    <button className="btn-il btn-outline" onClick={openChat} disabled={busy}>
      <MessageCircle size={15} /> Chat
    </button>
  );
}
