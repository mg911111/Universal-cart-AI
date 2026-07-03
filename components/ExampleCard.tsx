import Link from "next/link";

export function ExampleCard({ icon, title, prompt, accent }: { icon: string; title: string; prompt: string; accent: string }) {
  return (
    <Link href="/build" className="example-card group" style={{ "--accent": accent } as React.CSSProperties}>
      <span className="example-icon">{icon}</span>
      <div><p>{title}</p><span>“{prompt}”</span></div>
      <b>↗</b>
    </Link>
  );
}

