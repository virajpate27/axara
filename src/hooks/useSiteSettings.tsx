import { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { sb } from '@/integrations/supabase/dev';

// Defaults equal what was hard-coded in the site before settings existed, so an
// empty / unreachable settings table leaves the website looking exactly as it did.
export const DEFAULTS = {
  siteName: 'Axara Music Academy',
  footerText:
    'Preserving the rich heritage of Indian classical music through dedicated teaching and learning. Join us on a musical journey.',
  contact: { address: 'Mangaon, Chavan Hospital', phone: '+91 98765 43210', email: 'info@axaramusicacademy.com' },
};

// Pages a developer can switch off (the Home page can never be hidden).
export const TOGGLEABLE_PAGES = [
  { path: '/courses', label: 'Courses' },
  { path: '/gallery', label: 'Gallery' },
  { path: '/exam-registration', label: 'Exam Registration' },
  { path: '/inquiry', label: 'Inquiry' },
];

type SettingsMap = Record<string, unknown>;
interface Ctx {
  settings: SettingsMap;
  loaded: boolean;
  get: <T>(key: string, fallback: T) => T;
  isPageHidden: (path: string) => boolean;
  refresh: () => Promise<void>;
}
const SiteSettingsContext = createContext<Ctx | undefined>(undefined);
const CACHE_KEY = 'hh_site_settings_v1';

const readCache = (): SettingsMap => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { return {}; }
};

const hexFromHsl = (v: string) => v; // (colours are stored as "H S% L%" and applied as-is)

export const SiteSettingsProvider = ({ children }: { children: ReactNode }) => {
  const [settings, setSettings] = useState<SettingsMap>(readCache);   // cache avoids a flash of default text
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    const { data, error } = await sb.from('site_settings').select('key, value');
    if (!error && data) {
      const map: SettingsMap = {};
      data.forEach((r: { key: string; value: unknown }) => { map[r.key] = r.value; });
      setSettings(map);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(map)); } catch { /* storage unavailable */ }
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    refresh();
    // Pick up changes made in the Developer Panel immediately in open tabs.
    const channel = sb.channel('site-settings-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, () => { refresh(); })
      .subscribe();
    return () => { sb.removeChannel(channel); };
  }, [refresh]);

  const get = useCallback(<T,>(key: string, fallback: T): T => {
    const v = settings[key];
    return v === undefined || v === null || v === '' ? fallback : (v as T);
  }, [settings]);

  const hidden = useMemo(() => (Array.isArray(settings['nav.hidden_pages']) ? (settings['nav.hidden_pages'] as string[]) : []), [settings]);
  const isPageHidden = useCallback((path: string) => hidden.includes(path), [hidden]);

  // ---- apply branding to the document -------------------------------------------------
  useEffect(() => {
    const root = document.documentElement;
    const colour = (cssVar: string, key: string) => {
      const v = settings[key];
      if (typeof v === 'string' && /^\d{1,3} \d{1,3}% \d{1,3}%$/.test(v)) root.style.setProperty(cssVar, hexFromHsl(v));
      else root.style.removeProperty(cssVar);
    };
    colour('--primary', 'brand.primary_color');
    colour('--secondary', 'brand.secondary_color');
    colour('--accent', 'brand.accent_color');

    if (settings['theme.mode'] === 'dark') root.classList.add('dark');
    else if (settings['theme.mode'] === 'light') root.classList.remove('dark');

    const title = settings['site.title'];
    if (typeof title === 'string' && title) document.title = title;
    const desc = settings['site.description'];
    if (typeof desc === 'string' && desc) document.querySelector('meta[name="description"]')?.setAttribute('content', desc);

    const fav = settings['site.favicon_url'];
    if (typeof fav === 'string' && fav) {
      let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
      if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
      link.href = fav;
    }
  }, [settings]);

  return (
    <SiteSettingsContext.Provider value={{ settings, loaded, get, isPageHidden, refresh }}>
      {children}
    </SiteSettingsContext.Provider>
  );
};

export const useSiteSettings = () => {
  const ctx = useContext(SiteSettingsContext);
  if (!ctx) throw new Error('useSiteSettings must be used within SiteSettingsProvider');
  return ctx;
};
