import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import { PasekDemo } from "@/components/PasekDemo";
import "./globals.css";

const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const domena = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const title = "Demo: formularz, który zamienia się w czat";
const description =
  "Zwykły formularz na stronie kliniki po wysłaniu zamienia się w rozmowę. GPT-6 Luna dopytuje o szczegóły i umawia wizytę w kalendarzu. Klinika jest zmyślona.";

export const metadata: Metadata = {
  metadataBase: new URL(domena ? `https://${domena}` : "http://localhost:3000"),
  title,
  description,
  openGraph: { title, description, siteName: "Formularz, który zamienia się w czat", locale: "pl_PL", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#bfc3c7" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className={`${hanken.variable} antialiased`}>
      <body className="font-sans">
        <PasekDemo />
        {children}
      </body>
    </html>
  );
}
