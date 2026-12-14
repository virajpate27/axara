import { ReactNode, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Music, Wrench } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useSiteSettings, DEFAULTS } from '@/hooks/useSiteSettings';
import NotFound from '@/pages/NotFound';

// Wraps all routes. Applies three developer-controlled switches:
//  1. maintenance mode (admins/developers and the login page stay reachable)
//  2. hidden pages (shown as "not found" to everyone except admins)
//  3. idle sign-out timer
const OPEN_DURING_MAINTENANCE = ['/auth', '/reset-password'];

const SiteGate = ({ children }: { children: ReactNode }) => {
  const { get, isPageHidden } = useSiteSettings();
  const { user, isAdmin, isLoading, signOut } = useAuth();
  const { pathname } = useLocation();

  const maintenance = get<boolean>('maintenance.enabled', false) === true;
  const idleMinutes = Number(get<number>('security.idle_timeout_minutes', 0)) || 0;

  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    if (!user || idleMinutes <= 0) return;
    const reset = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => { signOut(); }, idleMinutes * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { events.forEach((e) => window.removeEventListener(e, reset)); clearTimeout(timer.current); };
  }, [user, idleMinutes, signOut]);

  if (maintenance && !OPEN_DURING_MAINTENANCE.includes(pathname)) {
    if (isLoading) return null;
    if (!isAdmin) {
      return (
        <div className="min-h-screen bg-hero-pattern flex items-center justify-center px-4">
          <div className="max-w-md text-center text-primary-foreground">
            <div className="w-16 h-16 rounded-xl bg-accent mx-auto flex items-center justify-center mb-6">
              <Wrench className="w-8 h-8 text-accent-foreground" />
            </div>
            <h1 className="font-display text-3xl font-bold mb-3">{get('site.name', DEFAULTS.siteName)}</h1>
            <p className="text-primary-foreground/80">
              {get('maintenance.message', 'We are performing scheduled maintenance. Please check back soon.')}
            </p>
            <a href="/auth" className="inline-flex items-center gap-2 mt-8 text-sm text-primary-foreground/60 hover:text-accent">
              <Music className="w-4 h-4" /> Staff login
            </a>
          </div>
        </div>
      );
    }
  }

  if (isPageHidden(pathname) && !isLoading && !isAdmin) return <NotFound />;
  return <>{children}</>;
};

export default SiteGate;
