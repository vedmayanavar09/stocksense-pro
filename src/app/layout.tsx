import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StockSense Pro",
  description:
    "Inventory, demand forecasting, expiry rescue, and budget-constrained reorder decisions for Indian MSMEs.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
