import { Link } from 'react-router-dom';
import { Music, Mail, Phone, MapPin, Facebook, Instagram, Youtube } from 'lucide-react';
import { useSiteSettings, DEFAULTS } from '@/hooks/useSiteSettings';

const footerLinks = [
  { name: 'Home', path: '/' },
  { name: 'Courses', path: '/courses' },
  { name: 'Exam Registration', path: '/exam-registration' },
  { name: 'Inquiry', path: '/inquiry' },
];

const Footer = () => {
  const { get, isPageHidden } = useSiteSettings();
  const siteName = get<string>('site.name', DEFAULTS.siteName);
  const logoUrl = get<string>('site.logo_url', '');
  const contact = { ...DEFAULTS.contact, ...get<Record<string, string>>('contact.info', {}) };
  const links = footerLinks.filter((l) => !isPageHidden(l.path));
  return (
    <footer className="bg-primary text-primary-foreground">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <Link to="/" className="flex items-center gap-2 mb-4">
              {logoUrl ? (
                <img src={logoUrl} alt={siteName} className="w-10 h-10 rounded-lg object-contain" />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center">
                  <Music className="w-6 h-6 text-accent-foreground" />
                </div>
              )}
              <span className="font-display text-xl font-bold">
                {siteName}
              </span>
            </Link>
            <p className="text-primary-foreground/70 text-sm leading-relaxed">
              {get<string>('site.footer_text', DEFAULTS.footerText)}
            </p>
          </div>

          <div>
            <h4 className="font-display text-lg font-semibold mb-4">Quick Links</h4>
            <ul className="space-y-2">
              {links.map((link) => (
                <li key={link.name}>
                  <Link
                    to={link.path}
                    className="text-primary-foreground/70 hover:text-accent transition-colors text-sm"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-lg font-semibold mb-4">Our Courses</h4>
            <ul className="space-y-2">
              {['Tabla', 'Classical Vocal', 'Harmonium', 'Guitar', 'Sugam Sangeet'].map((course) => (
                <li key={course}>
                  <Link
                    to="/courses"
                    className="text-primary-foreground/70 hover:text-accent transition-colors text-sm"
                  >
                    {course}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-lg font-semibold mb-4">Contact Us</h4>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 mt-1 text-accent flex-shrink-0" />
                <span className="text-primary-foreground/70 text-sm">
                  {contact.address}
                </span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-accent" />
                <span className="text-primary-foreground/70 text-sm">{contact.phone}</span>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-accent" />
                <span className="text-primary-foreground/70 text-sm">{contact.email}</span>
              </li>
            </ul>
            <div className="flex gap-4 mt-4">
              <a href="#" className="text-primary-foreground/70 hover:text-accent transition-colors">
                <Facebook className="w-5 h-5" />
              </a>
              <a href="#" className="text-primary-foreground/70 hover:text-accent transition-colors">
                <Instagram className="w-5 h-5" />
              </a>
              <a href="#" className="text-primary-foreground/70 hover:text-accent transition-colors">
                <Youtube className="w-5 h-5" />
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-primary-foreground/10 mt-8 pt-8 text-center">
          <p className="text-primary-foreground/60 text-sm">
            {get<string>('site.copyright_text', '') || `© ${new Date().getFullYear()} ${siteName}. All rights reserved.`}
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
