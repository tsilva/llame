import Link from "next/link";
import { LlameIcon } from "@/components/LlameIcon";

export default function NotFound() {
  return (
    <main className="llame-fallback">
      <section className="llame-surface">
        <LlameIcon size={72} alt="llame" />
        <h1>Page not found</h1>
        <p>Check the link or return to the homepage.</p>
        <Link href="/" className="llame-primary">Back to llame</Link>
      </section>
    </main>
  );
}
