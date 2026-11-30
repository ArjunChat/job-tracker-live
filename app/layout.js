import "./globals.css";
export const metadata = { title: "Job Tracker Live", description: "Describe the job you want, get a live tracker of matching roles, and track every application to an offer.", manifest: "/manifest.webmanifest", icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" }, appleWebApp: { capable: true, title: "Job Tracker", statusBarStyle: "black-translucent" } };
export const viewport = { themeColor: "#5B3FA0" };
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700;800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;700&display=swap" />
      </head>
      <body><div className="wrap">{children}</div></body>
    </html>
  );
}
