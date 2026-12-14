import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Music, User, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { useAuth } from '@/hooks/useAuth';
import { useSiteSettings, DEFAULTS } from '@/hooks/useSiteSettings';

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { isDeveloper } = useAuth();
  const { get, isPageHidden } = useSiteSettings();
  const siteName = get<string>('site.name', DEFAULTS.siteName);
  const logoUrl = get<string>('site.logo_url', '');
  const [firstWord, ...restWords] = siteName.split(' ');

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        setTimeout(() => {
          checkAdminRole(session.user.id);
        }, 0);
      } else {
        setIsAdmin(false);
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        checkAdminRole(session.user.id);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const checkAdminRole = async (userId: string) => {
    const { data } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'admin')
      .maybeSingle();
    setIsAdmin(!!data);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'Courses', path: '/courses' },
    { name: 'Gallery', path: '/gallery' },
    { name: 'Exam Registration', path: '/exam-registration' },
    { name: 'Inquiry', path: '/inquiry' },
  ];

  const visibleLinks = navLinks.filter((l) => !isPageHidden(l.path));

  const isActive = (path: string) => location.pathname === path;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-md border-b border-border">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center gap-2 group">
            {logoUrl ? (
              <img src={logoUrl} alt={siteName} className="w-10 h-10 rounded-lg object-contain group-hover:scale-105 transition-transform" />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center group-hover:scale-105 transition-transform">
                <Music className="w-6 h-6 text-primary-foreground" />
              </div>
            )}
            <span className="font-display text-xl font-bold text-foreground">
              {firstWord} <span className="text-accent">{restWords.join(' ')}</span>
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-6">
            {visibleLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                className={`nav-link py-2 text-sm font-medium ${
                  isActive(link.path) ? 'text-accent' : ''
                }`}
              >
                {link.name}
              </Link>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                <Link to="/dashboard">
                  <Button variant="ghost" size="sm" className="gap-2">
                    <User className="w-4 h-4" />
                    Dashboard
                  </Button>
                </Link>
                {isAdmin && (
                  <Link to="/admin">
                    <Button variant="outline" size="sm">
                      Admin Panel
                    </Button>
                  </Link>
                )}
                {isDeveloper && (
                  <Link to="/developer">
                    <Button variant="outline" size="sm">
                      Developer
                    </Button>
                  </Link>
                )}
                <Button variant="ghost" size="sm" onClick={handleLogout} className="gap-2">
                  <LogOut className="w-4 h-4" />
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Link to="/auth">
                  <Button variant="ghost" size="sm">
                    Login
                  </Button>
                </Link>
                <Link to="/auth?mode=signup">
                  <Button size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90">
                    Sign Up
                  </Button>
                </Link>
              </>
            )}
          </div>

          <button
            onClick={() => setIsOpen(!isOpen)}
            className="md:hidden p-2 rounded-lg hover:bg-muted transition-colors"
          >
            {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {isOpen && (
          <div className="md:hidden py-4 border-t border-border animate-fade-in">
            <div className="flex flex-col gap-2">
              {visibleLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setIsOpen(false)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive(link.path)
                      ? 'bg-accent/10 text-accent'
                      : 'hover:bg-muted'
                  }`}
                >
                  {link.name}
                </Link>
              ))}
              <div className="border-t border-border my-2" />
              {user ? (
                <>
                  <Link to="/dashboard" onClick={() => setIsOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium hover:bg-muted">
                    Dashboard
                  </Link>
                  {isAdmin && (
                    <Link to="/admin" onClick={() => setIsOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium hover:bg-muted">
                      Admin Panel
                    </Link>
                  )}
                  {isDeveloper && (
                    <Link to="/developer" onClick={() => setIsOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium hover:bg-muted">
                      Developer
                    </Link>
                  )}
                  <button onClick={() => { setIsOpen(false); handleLogout(); }} className="px-4 py-2 rounded-lg text-sm font-medium text-left hover:bg-muted">
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link to="/auth" onClick={() => setIsOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium hover:bg-muted">
                    Login
                  </Link>
                  <Link to="/auth?mode=signup" onClick={() => setIsOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium bg-accent text-accent-foreground">
                    Sign Up
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
