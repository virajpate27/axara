import { useSiteSettings } from '@/hooks/useSiteSettings';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

// Renders nothing until a developer adds FAQs in the Developer Panel, so the home page is unchanged by default.
const FaqSection = () => {
  const { get } = useSiteSettings();
  const faqs = get<{ q: string; a: string }[]>('content.faqs', []).filter((f) => f?.q && f?.a);
  if (!faqs.length) return null;
  return (
    <section className="py-16 bg-background">
      <div className="container mx-auto px-4 max-w-3xl">
        <h2 className="font-display text-3xl font-bold text-center mb-8">Frequently Asked Questions</h2>
        <Accordion type="single" collapsible>
          {faqs.map((f, i) => (
            <AccordionItem key={i} value={`faq-${i}`}>
              <AccordionTrigger className="text-left">{f.q}</AccordionTrigger>
              <AccordionContent className="whitespace-pre-line">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
};
export default FaqSection;
