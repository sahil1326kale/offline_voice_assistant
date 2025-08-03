import { usePWA } from '../hooks/usePWA';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, installApp } = usePWA();

  if (isInstalled) {
    return (
      <div className="flex items-center gap-2 text-green-600 text-sm">
        <span>✅</span>
        <span>App Installed</span>
      </div>
    );
  }

  if (!isInstallable) {
    return null;
  }

  return (
    <button
      onClick={installApp}
      className="flex items-center gap-2 px-3 py-1 bg-indigo-100 text-indigo-700 rounded-md text-sm hover:bg-indigo-200 transition-colors"
    >
      <span>📱</span>
      <span>Install App</span>
    </button>
  );
}
