import Link from "next/link";
import { APP_CONFIG } from "@/lib/config";
import { CartCount } from "@/components/CartCount";
import { SparkIcon } from "@/components/icons";

export function Header() {
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link href="/" className="logo" aria-label={`${APP_CONFIG.productName} home`}>
          <span className="logo-mark"><SparkIcon className="size-5" /></span>
          {APP_CONFIG.productName}
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          <Link href="/">Home</Link>
          <Link href="/build">Build</Link>
          <Link href="/results">Results</Link>
          <Link href="/cart">Cart</Link>
        </nav>
        <div className="header-actions">
          <CartCount />
          <Link href="/build" className="nav-cta">Find products <span>→</span></Link>
        </div>
      </div>
    </header>
  );
}
