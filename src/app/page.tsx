import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Boxes, Cpu, Github, HardDrive, ShieldCheck } from "lucide-react";
import { DEFAULT_MODEL } from "@/lib/constants";
import { downloadEstimate } from "@/lib/modelCache";
import { LlameIcon } from "@/components/LlameIcon";
import { homePageJsonLd, homePageMetadata, siteDescription, siteTagline } from "@/lib/siteMetadata";
import styles from "./page.module.css";

export const metadata: Metadata = homePageMetadata;

const SHELL_POINTS = [
  {
    icon: Boxes,
    label: "Qwen3.5 0.8B",
    detail: "Chat with images or choose SmolLM2 135M for a smaller download.",
  },
  {
    icon: ShieldCheck,
    label: "Private by default",
    detail: "Your messages and images stay on your device.",
  },
  {
    icon: Cpu,
    label: "WebGPU required",
    detail: "Use a WebGPU browser with hardware acceleration enabled.",
  },
  {
    icon: HardDrive,
    label: "Reusable downloads",
    detail: "Your browser saves model files when possible. Reopening the app may still require internet.",
  },
];

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homePageJsonLd) }}
      />
      <main className={styles.page}>
        <header className={styles.header}>
          <span>llame</span>
          <a
            href="https://github.com/tsilva/llame"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub repository"
            title="GitHub repository"
          >
            <Github size={24} strokeWidth={1.7} />
          </a>
        </header>
        <section className={styles.hero}>
          <LlameIcon size={112} className={styles.logo} />
          <h1>{siteTagline}</h1>
          <p className={styles.description}>{siteDescription}</p>
          <Link href="/chat?new=1" className={`llame-primary ${styles.launch}`}>
            Launch app <ArrowRight size={20} aria-hidden="true" />
          </Link>
          <p className={styles.requirements}>Requires WebGPU · About {downloadEstimate(DEFAULT_MODEL)} for the default model</p>
          <ul className={`llame-surface ${styles.points}`} aria-label="Before you start">
            {SHELL_POINTS.map(({ icon: Icon, label, detail }) => (
              <li key={label}>
                <span className="llame-tile"><Icon size={24} strokeWidth={1.7} aria-hidden="true" /></span>
                <div>
                  <h2>{label}</h2>
                  <p>{detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
