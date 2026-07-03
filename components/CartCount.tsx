"use client";

import Link from "next/link";
import { useCartItems } from "@/lib/use-cart";
import { CartIcon } from "@/components/icons";

export function CartCount({ floating = false }: { floating?: boolean }) {
  const count = useCartItems().length;

  return (
    <Link href="/cart" className={floating ? "floating-cart" : "header-cart"} aria-label={`Cart with ${count} items`}>
      <CartIcon className="size-5" />
      {floating && <span>View cart</span>}
      <b>{count}</b>
    </Link>
  );
}
