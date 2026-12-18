import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AntiJob Personal | Resume Matcher & 80%+ Auto-Apply",
  description:
    "Personal job search autopilot: upload your resume, scan live startup job boards, score JD-to-resume fit, and auto-apply above 80%.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans text-neutral-900 antialiased selection:bg-rose-200 selection:text-neutral-900">
        {children}
      </body>
    </html>
  );
}
