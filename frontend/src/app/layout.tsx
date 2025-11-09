import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { ThemeRegistry } from '@/providers/ThemeRegistry';
import { ReactQueryProvider } from '@/providers/ReactQueryProvider';
import { MainLayout } from '@/components/layout/MainLayout';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'STEM PACTS - Student Success Platform',
  description: 'Supporting Student Success in STEM Education',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className} suppressHydrationWarning>
        <ThemeRegistry>
          <ReactQueryProvider>
            <MainLayout>
              {children}
            </MainLayout>
          </ReactQueryProvider>
        </ThemeRegistry>
      </body>
    </html>
  );
}
