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
const title = "Klinika. Wizyta u dentysty umówiona w rozmowie";
const description =
  "Strona demonstracyjna zmyślonej kliniki stomatologicznej. Jedno pytanie, krótka rozmowa i wizyta w kalendarzu dentysty.";

export const metadata: Metadata = {
  metadataBase: new URL(domena ? `https://${domena}` : "http://localhost:3000"),
  title,
  description,
  openGraph: { title, description, siteName: "Klinika", locale: "pl_PL", type: "website" },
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
