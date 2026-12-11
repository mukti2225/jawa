import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { AppShell } from "@/components/layout/app-shell";
import { ServiceWorkerRegister } from "@/components/pwa/sw-register";
import { getUnreadNotificationCount } from "@/core/notifications/engine";
import { getOwnerContext } from "@/lib/auth/owner";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "JAWIR",
  description: "Hidupmu, terhubung. Sistem Kecerdasan Personal untuk pemilik tunggal.",
  applicationName: "JAWIR",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "JAWIR",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/icons/icon-192.png?v=2",
    apple: "/icons/apple-touch-icon.png?v=2",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#101010",
};

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem('jarvis-theme');
    if (stored === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

async function AuthenticatedShell({
  children,
}: {
  children: React.ReactNode;
}) {
  let owner: { displayName: string; email: string } | null = null;
  let unreadNotifications = 0;
  try {
    const context = await getOwnerContext();
    if (context) {
      owner = {
        displayName: context.profile.displayName,
        email: context.profile.email,
      };
      unreadNotifications = await getUnreadNotificationCount(context.userId);
    }
  } catch {
    owner = null;
  }

  return (
    <AppShell owner={owner} unreadNotifications={unreadNotifications}>
      {children}
    </AppShell>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full" suppressHydrationWarning>
        <ServiceWorkerRegister />
        <ThemeProvider>
          <Suspense
            fallback={
              <div className="min-h-dvh bg-background text-foreground">
                {children}
              </div>
            }
          >
            <AuthenticatedShell>{children}</AuthenticatedShell>
          </Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
