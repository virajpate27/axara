import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowRight, Play, Music2, Award, Users } from 'lucide-react';
import { useSiteSettings } from '@/hooks/useSiteSettings';

const HeroSection = () => {
  const { get } = useSiteSettings();
  return (
    <section className="relative min-h-screen bg-hero-pattern overflow-hidden">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 -left-20 w-96 h-96 bg-accent/10 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-accent/5 rounded-full blur-3xl animate-float animation-delay-400" />
      </div>

      <div className="container mx-auto px-4 pt-32 pb-20 relative">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div className="text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 mb-6 animate-fade-in">
              <Music2 className="w-4 h-4 text-accent" />
              <span className="text-primary-foreground/90 text-sm">
                {get('hero.badge', 'Nurturing Musical Excellence Since 1995')}
              </span>
            </div>

            <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-bold text-primary-foreground mb-6 animate-fade-in animation-delay-200">
              {get('hero.title_plain', 'Discover the')}{' '}
              <span className="text-gradient-gold">{get('hero.title_highlight', 'Magic of Music')}</span>
            </h1>

            <p className="text-primary-foreground/80 text-lg md:text-xl max-w-xl mx-auto lg:mx-0 mb-8 animate-fade-in animation-delay-400">
              {get('hero.subtitle', 'Learn Tabla, Classical Vocal, Harmonium, Guitar and more from experienced masters. Start your musical journey today.')}
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start animate-fade-in animation-delay-600">
              <Link to="/courses">
                <Button size="lg" className="btn-gold gap-2 w-full sm:w-auto">
                  Explore Courses
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/inquiry">
                <Button 
                  size="lg" 
                  variant="outline" 
                  className="bg-[hsl(140,60%,40%)] text-[hsl(0,0%,0%)] hover:bg-[hsl(140,60%,35%)] border-[hsl(140,60%,40%)] gap-2 w-full sm:w-auto font-semibold"
                >
                  <Play className="w-4 h-4" />
                  Book a Demo
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-6 mt-12 animate-fade-in animation-delay-600">
              <div className="text-center lg:text-left">
                <div className="font-display text-3xl md:text-4xl font-bold text-accent">500+</div>
                <div className="text-primary-foreground/70 text-sm">Students Trained</div>
              </div>
              <div className="text-center lg:text-left">
                <div className="font-display text-3xl md:text-4xl font-bold text-accent">25+</div>
                <div className="text-primary-foreground/70 text-sm">Expert Teachers</div>
              </div>
              <div className="text-center lg:text-left">
                <div className="font-display text-3xl md:text-4xl font-bold text-accent">5</div>
                <div className="text-primary-foreground/70 text-sm">Music Courses</div>
              </div>
            </div>
          </div>

          <div className="relative hidden lg:block">
            <div className="relative w-full aspect-square max-w-md mx-auto">
              <div className="absolute inset-8 rounded-full bg-gradient-to-br from-accent/30 to-accent/10 backdrop-blur-sm border border-white/20 animate-float">
                <div className="absolute inset-8 rounded-full bg-gradient-to-br from-white/20 to-white/5 flex items-center justify-center">
                  <Music2 className="w-24 h-24 text-accent" />
                </div>
              </div>

              <div className="absolute top-0 right-0 glass-card p-4 animate-float animation-delay-200">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-accent/20 flex items-center justify-center">
                    <Award className="w-5 h-5 text-accent" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-foreground">Certified</div>
                    <div className="text-xs text-muted-foreground">Courses</div>
                  </div>
                </div>
              </div>

              <div className="absolute bottom-10 left-0 glass-card p-4 animate-float animation-delay-400">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-accent/20 flex items-center justify-center">
                    <Users className="w-5 h-5 text-accent" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-foreground">1-on-1</div>
                    <div className="text-xs text-muted-foreground">Sessions</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0">
        <svg viewBox="0 0 1440 120" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M0 120L60 110C120 100 240 80 360 70C480 60 600 60 720 65C840 70 960 80 1080 85C1200 90 1320 90 1380 90L1440 90V120H1380C1320 120 1200 120 1080 120C960 120 840 120 720 120C600 120 480 120 360 120C240 120 120 120 60 120H0Z"
            fill="hsl(var(--background))"
          />
        </svg>
      </div>
    </section>
  );
};

export default HeroSection;
