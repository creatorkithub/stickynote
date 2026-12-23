import { StrictMode, lazy, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import './index.css';
import { App } from './App';
import { ScrollToTop } from './components/ScrollToTop';

const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage').then(m => ({ default: m.PrivacyPolicyPage })));
const WindowsAppPrivacyPolicyPage = lazy(() => import('./pages/WindowsAppPrivacyPolicyPage').then(m => ({ default: m.WindowsAppPrivacyPolicyPage })));
const TermsOfServicePage = lazy(() => import('./pages/TermsOfServicePage').then(m => ({ default: m.TermsOfServicePage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then(m => ({ default: m.ContactPage })));
const DownloadPage = lazy(() => import('./pages/DownloadPage').then(m => ({ default: m.DownloadPage })));
const BlogIndex = lazy(() => import('./pages/BlogIndex').then(m => ({ default: m.BlogIndex })));
const BlogPost = lazy(() => import('./pages/BlogPost').then(m => ({ default: m.BlogPost })));
const InstallPage = lazy(() => import('./pages/InstallPage').then(m => ({ default: m.InstallPage })));
const UninstallPage = lazy(() => import('./pages/UninstallPage').then(m => ({ default: m.UninstallPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then(m => ({ default: m.AboutPage })));

export function SEOVisibilityManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    const seoElement = document.getElementById('seo-content');
    if (pathname === '/') {
      // Subpage static HTML files replace #seo-content with an sr-only fallback.
      // Perform a clean reload so returning home loads the full homepage landing section.
      if (!seoElement || seoElement.classList.contains('sr-only')) {
        window.location.replace(window.location.href);
        return;
      }
      seoElement.style.display = 'flex';
    } else if (seoElement) {
      seoElement.style.display = 'none';
    }
  }, [pathname]);

  return null;
}

const PageLoader = (
  <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm font-medium">
    Loading...
  </div>
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <ScrollToTop />
        <SEOVisibilityManager />
        <Suspense fallback={PageLoader}>
          <Routes>
            <Route path="/" element={<App />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/windows-app-privacy" element={<WindowsAppPrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsOfServicePage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/download" element={<DownloadPage />} />
            <Route path="/blog" element={<BlogIndex />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/install" element={<InstallPage />} />
            <Route path="/uninstall" element={<UninstallPage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </HelmetProvider>
  </StrictMode>,
);

// Register Progressive Web App (PWA) Service Worker
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(
      (registration) => {
        console.log('PWA ServiceWorker registered with scope:', registration.scope);
      },
      (err) => {
        console.error('PWA ServiceWorker registration failed:', err);
      }
    );
  });
}
