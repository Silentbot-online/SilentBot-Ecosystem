import type { Metadata } from 'next';
import DirectorySearchTool from './directory-search-tool';
import './globals.css';
export const metadata: Metadata = {
 title: 'Silent Bot | Ecosystem Control Center',
 description: 'One workspace for the complete Silent Bot ecosystem. Manage projects, connections, release plans and operations.',
 robots: { index: false, follow: false },
 icons: { icon: [{ url: '/silentbot-favicon-32.png', sizes: '32x32', type: 'image/png' }, { url: '/silentbot-favicon.ico', type: 'image/x-icon' }], shortcut: '/silentbot-favicon.ico' },
};
export default function RootLayout({ children }: Readonly<{children:React.ReactNode}>) {
 return <html lang="en"><body>{children}<DirectorySearchTool /><script type="module" async src="/webmcp.js" /></body></html>;
}
