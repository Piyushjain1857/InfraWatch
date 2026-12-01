const STORAGE_KEY = 'iw_color_scheme';

export function getStoredColorScheme() {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : 'system';
  } catch {
    return 'system';
  }
}

export function applyColorScheme(preference) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const content = preference === 'light' || preference === 'dark' ? preference : 'light dark';
  if (meta) {
    meta.setAttribute('content', content);
  }
  try {
    if (preference === 'light' || preference === 'dark') {
      localStorage.setItem(STORAGE_KEY, preference);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage contexts
  }
  window.dispatchEvent(new CustomEvent('iw:theme-changed', { detail: preference }));
}

export function initColorSchemeListener() {
  const onStorage = (e) => {
    if (e.key === STORAGE_KEY) {
      applyColorScheme(getStoredColorScheme());
    }
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
