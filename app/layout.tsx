import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'ClearCV — Resume builder', description: 'Build a professional, ATS-friendly resume.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
