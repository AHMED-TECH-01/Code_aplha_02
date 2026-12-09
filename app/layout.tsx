import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { AppProviders } from '@/components/providers/AppProviders';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Meridian — CodeAlpha Project Management',
  description:
    'Multi-user collaborative project management platform with workspaces, role-based access control, interactive Kanban boards, real-time updates, and 3D spatial sprint topology.',
  openGraph: {
    title: 'Meridian — CodeAlpha Project Management',
    description:
      'Multi-user collaborative project management platform with workspaces, role-based access control, interactive Kanban boards, real-time updates, and 3D spatial sprint topology.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Meridian — CodeAlpha Project Management',
    description:
      'Multi-user collaborative project management platform with workspaces, role-based access control, interactive Kanban boards, real-time updates, and 3D spatial sprint topology.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body suppressHydrationWarning className="min-h-screen bg-[#f8f8f7] text-[#141416] antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
