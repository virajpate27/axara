import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Loader2, Send, Phone, Mail, MapPin, Clock, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';

const inquirySchema = z.object({
  name: z.string()
    .min(2, 'Name must be at least 2 characters')
    .max(200)
    .regex(/^[A-Za-z\s]+$/, 'Name must contain only alphabets and spaces'),
  email: z.string().email('Invalid email address').max(200),
  phone: z.string().regex(/^\d{10}$/, 'Phone number must be exactly 10 digits'),
  mobile: z.string().optional().refine(
    (val) => !val || /^\d{10}$/.test(val),
    'Alternate number must be exactly 10 digits'
  ),
  message: z.string().min(10, 'Message must be at least 10 characters').max(2000),
});

const Inquiry = () => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [referenceNumber, setReferenceNumber] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    mobile: '',
    message: '',
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setErrors(prev => ({ ...prev, [name]: '' }));
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Only allow alphabets and spaces
    const value = e.target.value.replace(/[^A-Za-z\s]/g, '');
    setFormData(prev => ({ ...prev, name: value }));
    setErrors(prev => ({ ...prev, name: '' }));
  };

  const handleAlternateMobileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 10);
    setFormData(prev => ({ ...prev, mobile: value }));
    setErrors(prev => ({ ...prev, mobile: '' }));
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 10);
    setFormData(prev => ({ ...prev, phone: value }));
    setErrors(prev => ({ ...prev, phone: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const result = inquirySchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.errors.forEach(err => {
        if (err.path[0]) {
          fieldErrors[err.path[0] as string] = err.message;
        }
      });
      setErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);

    const { data, error } = await supabase.from('inquiries').insert({
      name: formData.name,
      email: formData.email,
      phone_number: formData.phone,
      mobile: formData.mobile || null,
      message: formData.message,
    }).select('reference_number').single();

    if (error) {
      toast.error('Failed to submit inquiry. Please try again.');
    } else {
      setReferenceNumber(data?.reference_number || null);
      setIsSubmitted(true);
      toast.success('Inquiry submitted successfully!');
    }

    setIsSubmitting(false);
  };

  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <section className="pt-24 pb-20">
          <div className="container mx-auto px-4">
            <div className="max-w-xl mx-auto text-center animate-fade-in">
              <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-6">
                <CheckCircle className="w-10 h-10 text-accent" />
              </div>
              <h1 className="font-display text-3xl font-bold text-foreground mb-4">
                Thank You!
              </h1>
              <p className="text-muted-foreground mb-6">
                Your inquiry has been submitted successfully. Our team will get back to you shortly.
              </p>
              
              {referenceNumber && (
                <Alert className="mb-6 text-left">
                  <AlertDescription>
                    <strong>Reference Number:</strong>
                    <p className="font-mono text-lg mt-1">{referenceNumber}</p>
                    <p className="text-sm text-muted-foreground mt-2">
                      Please save this reference number for future correspondence.
                    </p>
                  </AlertDescription>
                </Alert>
              )}

              <Button 
                onClick={() => {
                  setIsSubmitted(false);
                  setFormData({ name: '', email: '', phone: '', mobile: '', message: '' });
                }}
                className="bg-accent text-accent-foreground"
              >
                Submit Another Inquiry
              </Button>
            </div>
          </div>
        </section>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <section className="pt-24 pb-20">
        <div className="container mx-auto px-4">
          <div className="text-center max-w-3xl mx-auto mb-12 animate-fade-in">
            <h1 className="font-display text-4xl md:text-5xl font-bold text-foreground mb-4">
              Get in <span className="text-gradient-gold">Touch</span>
            </h1>
            <p className="text-muted-foreground text-lg">
              Have questions about our courses? Want to book a demo class? 
              We'd love to hear from you!
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 max-w-6xl mx-auto">
            <div className="animate-fade-in animation-delay-200">
              <div className="card-musical p-8 h-full">
                <h2 className="font-display text-2xl font-bold text-foreground mb-6">
                  Contact Information
                </h2>

                <div className="space-y-6">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                      <MapPin className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground mb-1">Visit Us</h3>
                      <p className="text-muted-foreground">
                        Chavan Hospital, Beside Petrol Pump,<br />
                        Mangaon, Maharashtra, India
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                      <Phone className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground mb-1">Call Us</h3>
                      <p className="text-muted-foreground">
                        +91 98765 43210<br />
                        +91 87654 32109
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                      <Mail className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground mb-1">Email Us</h3>
                      <p className="text-muted-foreground">
                        info@axaramusicacademy.com<br />
                        admissions@axaramusicacademy.com
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                      <Clock className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground mb-1">Working Hours</h3>
                      <p className="text-muted-foreground">
                        Monday - Saturday: 9:00 AM - 8:00 PM<br />
                        Sunday: 10:00 AM - 4:00 PM
                      </p>
                    </div>
                  </div>
                </div>

                {/* Google Map */}
                <div className="mt-8">
                  <h3 className="font-semibold text-foreground mb-3">Our Location</h3>
                  <div className="rounded-lg overflow-hidden border border-border">
                    <iframe
                      src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3800.0!2d73.27!3d18.23!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2zMTjCsDEzJzQ4LjAiTiA3M8KwMTYnMTIuMCJF!5e0!3m2!1sen!2sin!4v1"
                      width="100%"
                      height="250"
                      style={{ border: 0 }}
                      allowFullScreen
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                      title="Axara Music Academy Location"
                    />
                  </div>
                  <p className="text-sm text-muted-foreground mt-2">
                    📍 Chavan Hospital, Beside Petrol Pump, Mangaon, Maharashtra, India
                  </p>
                </div>
              </div>
            </div>

            <div className="animate-fade-in animation-delay-400">
              <div className="card-musical p-8">
                <h2 className="font-display text-2xl font-bold text-foreground mb-6">
                  Send Us a Message
                </h2>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name <span className="text-destructive">*</span></Label>
                    <Input id="name" name="name" type="text" placeholder="Enter your full name (alphabets only)" value={formData.name} onChange={handleNameChange} className={errors.name ? 'border-destructive' : ''} />
                    {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address <span className="text-destructive">*</span></Label>
                    <Input id="email" name="email" type="email" placeholder="Enter your email" value={formData.email} onChange={handleChange} className={errors.email ? 'border-destructive' : ''} />
                    {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone Number <span className="text-destructive">*</span></Label>
                    <Input id="phone" name="phone" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} placeholder="Enter 10 digit phone number" value={formData.phone} onChange={handlePhoneChange} className={errors.phone ? 'border-destructive' : ''} />
                    {errors.phone && <p className="text-sm text-destructive">{errors.phone}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="mobile">Alternate Mobile (Optional)</Label>
                    <Input id="mobile" name="mobile" type="tel" inputMode="numeric" maxLength={10} placeholder="Enter 10 digit alternate number" value={formData.mobile} onChange={handleAlternateMobileChange} className={errors.mobile ? 'border-destructive' : ''} />
                    {errors.mobile && <p className="text-sm text-destructive">{errors.mobile}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="message">Message <span className="text-destructive">*</span></Label>
                    <Textarea id="message" name="message" placeholder="Write your message here..." rows={5} value={formData.message} onChange={handleChange} className={errors.message ? 'border-destructive' : ''} />
                    {errors.message && <p className="text-sm text-destructive">{errors.message}</p>}
                  </div>

                  <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 gap-2" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> Sending...</>
                    ) : (
                      <><Send className="w-4 h-4" /> Send Message</>
                    )}
                  </Button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Inquiry;
