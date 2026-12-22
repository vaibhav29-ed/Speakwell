import { GeistSans } from "geist/font/sans";
import "./style.css";
import "./notebook.css";
export const metadata = {
  title: "Speakwell — Speak freely. Stay organized.",
  manifest: "/manifest.json",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={GeistSans.className}>{children}</body>
    </html>
  );
}
