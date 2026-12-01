import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const TRANSLATIONS = {
  en: {
    brandName: 'InfraWatch AI',
    tagline: 'Smarter Infrastructure. Safer Cities.',
    navHome: 'Home',
    navTrack: 'Track Complaint',
    navMap: 'Public Issue Map',
    navTransparency: 'Transparency Portal',
    navSignIn: 'Sign In',
    navReportIssue: 'Report an Issue',
    navDashboard: 'Dashboard',
    navLogout: 'Logout',
    heroBadge: 'Enterprise Smart City Infrastructure Intelligence',
    heroHeadline: 'Smarter Infrastructure. Safer Cities.',
    heroSub:
      'Report urban infrastructure hazards with Gemini multimodal photo analysis, real-time PostGIS duplicate detection, SLA-driven dispatch, and verifiable repair completion.',
    ctaReport: 'Report an Issue',
    ctaTrack: 'Track Complaint',
    ctaTransparency: 'Public Transparency',
    ctaMap: 'Explore Issue Map',
    offlineBanner: 'You are currently offline. Draft complaints can be saved locally and synchronized when connectivity returns.',
    onlineSyncReady: 'Offline draft(s) ready to synchronize.',
    syncNow: 'Sync Drafts',
    languageLabel: 'Language',
    copilotTitle: 'InfraWatch AI Copilot',
    submitComplaint: 'Submit Infrastructure Complaint',
  },
  hi: {
    brandName: 'इंफ्रावॉच AI',
    tagline: 'स्मार्ट अवसंरचना। सुरक्षित शहर।',
    navHome: 'होम',
    navTrack: 'शिकायत ट्रैक करें',
    navMap: 'सार्वजनिक मानचित्र',
    navTransparency: 'पारदर्शिता पोर्टल',
    navSignIn: 'साइन इन',
    navReportIssue: 'समस्या दर्ज करें',
    navDashboard: 'डैशबोर्ड',
    navLogout: 'लॉग आउट',
    heroBadge: 'स्मार्ट सिटी अवसंरचना इंटेलिजेंस प्लेटफ़ॉर्म',
    heroHeadline: 'स्मार्ट अवसंरचना। सुरक्षित शहर।',
    heroSub:
      'जेमिनी AI फोटो विश्लेषण, PostGIS डुप्लिकेट जांच, SLA-आधारित कार्य आवंटन और सत्यापित मरम्मत ट्रैकिंग के साथ नागरिक समस्याओं की रिपोर्ट करें।',
    ctaReport: 'समस्या दर्ज करें',
    ctaTrack: 'शिकायत ट्रैक करें',
    ctaTransparency: 'सार्वजनिक पारदर्शिता',
    ctaMap: 'मानचित्र देखें',
    offlineBanner: 'आप वर्तमान में ऑफ़लाइन हैं। ड्राफ़्ट स्थानीय रूप से सहेजे जा सकते हैं और ऑनलाइन होने पर सिंक किए जा सकते हैं।',
    onlineSyncReady: 'ऑफ़लाइन ड्राफ़्ट सिंक के लिए तैयार हैं।',
    syncNow: 'ड्राफ़्ट सिंक करें',
    languageLabel: 'भाषा',
    copilotTitle: 'इंफ्रावॉच AI सहायक',
    submitComplaint: 'शिकायत दर्ज करें',
  },
};

const I18nContext = createContext(null);
const LOCALE_STORAGE_KEY = 'iw_locale';

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(() => {
    try {
      const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
      return saved === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore restricted storage
    }
  }, [locale]);

  const setLocale = useCallback((nextLocale) => {
    setLocaleState(nextLocale === 'hi' ? 'hi' : 'en');
  }, []);

  const t = useCallback(
    (key, fallback = '') => TRANSLATIONS[locale]?.[key] || TRANSLATIONS.en[key] || fallback || key,
    [locale]
  );

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: 'en',
      setLocale: () => {},
      t: (k, fb = '') => TRANSLATIONS.en[k] || fb || k,
    };
  }
  return ctx;
}
