import { MotionConfig } from 'motion/react'
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from '@/shared/ErrorBoundary'
import { Toaster } from '@/shared/ui/toast'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { Footer } from './Footer'
import { Header } from './Header'
import { ThemeSync } from './ThemeSync'
import { PageLoading, RouteError } from './states'

const BuilderPage = lazy(() => import('@/features/builder/BuilderPage'))
const ExplorerPage = lazy(() => import('@/features/explorer/ExplorerPage'))
const BuildsPage = lazy(() => import('@/features/builds/BuildsPage'))
const GuidesPage = lazy(() => import('@/features/guides/GuidesPage'))
const ComparePage = lazy(() => import('@/features/compare/ComparePage'))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'))
const PrintPage = lazy(() => import('@/features/export/PrintPage'))

function NotFound() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-lg font-semibold">{t('errors.notFoundTitle')}</h1>
      <p className="mt-2 text-fg-muted">{t('errors.notFoundBody')}</p>
    </div>
  )
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider>
        <ThemeSync />
        <div className="app-shell flex h-dvh flex-col overflow-hidden">
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[100] focus:rounded-control focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-fg"
          >
            <SkipLabel />
          </a>
          <div className="print:hidden">
            <Header />
          </div>
          <main id="main" className="app-main relative min-h-0 flex-1 overflow-hidden" tabIndex={-1}>
            <ErrorBoundary fallback={(reset, error) => <RouteError error={error} onRetry={reset} />}>
              <Suspense fallback={<PageLoading />}>
                <Routes>
                  <Route path="/" element={<Navigate to="/builder" replace />} />
                  <Route path="/builder" element={<BuilderPage />} />
                  <Route path="/explorer" element={<ExplorerPage />} />
                  <Route path="/builds" element={<BuildsPage />} />
                  <Route path="/guides" element={<GuidesPage />} />
                  <Route path="/guides/:slug" element={<GuidesPage />} />
                  <Route path="/compare" element={<ComparePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/print/:kind" element={<PrintPage />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </main>
          <div className="app-footer print:hidden">
            <Footer />
          </div>
        </div>
        <Toaster />
      </TooltipProvider>
    </MotionConfig>
  )
}

function SkipLabel() {
  const { t } = useTranslation()
  return <>{t('nav.skip')}</>
}
