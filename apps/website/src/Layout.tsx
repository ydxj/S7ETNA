import { colors, logo } from '@s7etna/design-system';
import { Menu, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

export function LogoMark({ size = 32, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <svg width={size} height={size} viewBox={logo.viewBox} aria-hidden>
      <path d={logo.star} fill={inverted ? '#FFFFFF' : colors.teal[600]} />
      <path d={logo.cross} fill={inverted ? colors.teal[700] : colors.canvas} />
      <circle cx="32" cy="32" r="3.2" fill={inverted ? '#FFFFFF' : colors.teal[600]} />
    </svg>
  );
}

export function Wordmark({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={30} inverted={inverted} />
      <span className="leading-none">
        <span className={`block font-semibold tracking-[0.1em] text-[16px] ${inverted ? 'text-white' : 'text-ink-900'}`}>S7ETNA</span>
        <span className={`block font-arabic text-[12px] mt-0.5 ${inverted ? 'text-teal-100' : 'text-teal-700'}`}>صحتنا</span>
      </span>
    </span>
  );
}

const LINKS: [string, string][] = [['#solution', 'Solution'], ['#applications', 'Applications'], ['#identification', 'Identification'], ['#coordination', 'Parcours de soins'], ['#securite', 'Sécurité'], ['#faq', 'FAQ']];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 12);
    h();
    window.addEventListener('scroll', h, { passive: true });
    return () => window.removeEventListener('scroll', h);
  }, []);
  return (
    <header className={`sticky top-0 z-50 transition-colors ${scrolled ? 'bg-surface/95 backdrop-blur border-b border-ink-200/70' : 'bg-canvas'}`}>
      <div className="max-w-site mx-auto px-6 h-16 flex items-center gap-8">
        <a href="#top" aria-label="S7ETNA — accueil"><Wordmark /></a>
        <nav className="hidden lg:flex items-center gap-6 text-[14.5px] text-ink-700" aria-label="Navigation principale">
          {LINKS.map(([href, label]) => <a key={href} href={href} className="hover:text-teal-700">{label}</a>)}
        </nav>
        <div className="ms-auto hidden lg:flex items-center gap-3">
          <a href="#contact" className="text-[14.5px] text-ink-700 hover:text-teal-700">Contact</a>
          <a href="#contact" className="h-10 px-4 inline-flex items-center rounded-md bg-teal-700 text-white text-[14.5px] font-medium hover:bg-teal-800">Demander une démonstration</a>
        </div>
        <button className="ms-auto lg:hidden h-10 w-10 grid place-items-center" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>{open ? <X /> : <Menu />}</button>
      </div>
      {open && (
        <nav className="lg:hidden border-t border-ink-200 bg-surface px-6 py-4 flex flex-col gap-3">
          {[...LINKS, ['#contact', 'Contact'] as [string, string]].map(([href, label]) => <a key={href} href={href} onClick={() => setOpen(false)} className="py-1 text-ink-900">{label}</a>)}
        </nav>
      )}
    </header>
  );
}

export function Section({ id, eyebrow, title, intro, children, tone = 'canvas', className = '' }: { id?: string; eyebrow?: string; title?: ReactNode; intro?: ReactNode; children: ReactNode; tone?: 'canvas' | 'white' | 'ink' | 'teal'; className?: string }) {
  const bg = { canvas: 'bg-canvas', white: 'bg-surface', ink: 'bg-ink-900 text-white', teal: 'bg-teal-800 text-white' }[tone];
  const dark = tone === 'ink' || tone === 'teal';
  return (
    <section id={id} className={`${bg} ${className}`}>
      <div className="max-w-site mx-auto px-6 py-20 lg:py-24">
        {(eyebrow || title) && (
          <div className="max-w-3xl mb-12">
            {eyebrow && <p className={dark ? 'eyebrow !text-teal-200' : 'eyebrow'}>{eyebrow}</p>}
            {title && <h2 className={`h-display text-[34px] lg:text-[42px] leading-[1.12] mt-3 ${dark ? '!text-white' : ''}`}>{title}</h2>}
            {intro && <p className={`mt-5 text-[18px] leading-relaxed ${dark ? 'text-ink-200' : 'text-ink-700'}`}>{intro}</p>}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="bg-ink-900 text-ink-300">
      <div className="max-w-site mx-auto px-6 pt-16 pb-10">
        <div className="grid lg:grid-cols-[1.4fr_1fr_1fr_1fr] gap-10">
          <div>
            <Wordmark inverted />
            <p className="mt-5 text-[14.5px] leading-relaxed max-w-sm">Une identité médicale. Un écosystème de santé connecté.</p>
            <p className="mt-2 font-arabic text-[15px] text-ink-400" dir="rtl">هوية طبية واحدة، ومنظومة صحية متكاملة.</p>
          </div>
          <FooterCol title="Produit" links={[['#applications', 'Application patient'], ['#applications', 'Application professionnelle'], ['#plateforme', 'Plateforme hospitalière'], ['#assistant', 'Assistant']]} />
          <FooterCol title="Confiance" links={[['#securite', 'Sécurité et confidentialité'], ['#identification', 'Identification NFC et QR'], ['#faq', 'Questions fréquentes']]} />
          <FooterCol title="Contact" links={[['#contact', 'Demander une démonstration'], ['#contact', 'Devenir établissement pilote']]} />
        </div>
        <div className="mt-14 pt-6 border-t border-ink-700 flex flex-col lg:flex-row gap-3 lg:items-center justify-between text-[13px] text-ink-400">
          <p>S7ETNA est un projet en phase de démonstration. Les données présentées sont entièrement fictives.</p>
          <p>Aucune certification, homologation ni partenariat institutionnel n'est revendiqué à ce stade.</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="text-[12.5px] font-semibold uppercase tracking-[0.12em] text-ink-500">{title}</p>
      <ul className="mt-4 space-y-2.5 text-[14.5px]">{links.map(([h, l]) => <li key={l}><a href={h} className="hover:text-white">{l}</a></li>)}</ul>
    </div>
  );
}
