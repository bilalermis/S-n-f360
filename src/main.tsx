import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';

import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __SINIF360_MOUNTED__?: boolean;
  }
}

class AppErrorBoundary extends React.Component<
  {children: React.ReactNode},
  {error: Error | null}
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {error: null};
  }

  static getDerivedStateFromError(error: Error) {
    return {error};
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-[#111827] p-6">
          <div className="max-w-lg w-full rounded-xl bg-white border border-slate-200 p-6 space-y-3">
            <h1 className="text-xl font-bold text-slate-900">Sınıf360 başlatılırken bir sorun oluştu</h1>
            <p className="text-sm text-slate-600">
              Tarayıcınız yerel depolama (IndexedDB) erişimini kısıtlıyor olabilir veya önbellekte eski bir sürüm
              kalmış olabilir. Sayfayı yenileyerek tekrar deneyebilirsiniz.
            </p>
            <pre className="text-xs bg-slate-100 rounded-lg p-3 overflow-x-auto text-red-700 font-mono">
              {this.state.error.message}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654]"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function mountApp() {
  const container = document.getElementById('root');
  if (!container) return;
  window.__SINIF360_MOUNTED__ = true;
  createRoot(container).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountApp, {once: true});
} else {
  mountApp();
}
