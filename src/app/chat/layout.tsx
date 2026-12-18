import type { Metadata } from "next";
import { chatPageMetadata } from "@/lib/siteMetadata";
import "../globals.css";
import "./chat.css";

export const metadata: Metadata = chatPageMetadata;

export default function ChatLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
