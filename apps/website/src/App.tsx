import { Contact } from './Contact';
import { Footer, Nav } from './Layout';
import { Assistant, Benefits, Centralization, Coordination, Faq, Hero, Identification, Platform, PatientApp, Problem, ProfessionalApp, Security, Solution } from './Sections';

export function App() {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-surface focus:px-3 focus:py-2 focus:rounded">Aller au contenu</a>
      <Nav />
      <main id="main">
        <Hero />
        <Problem />
        <Solution />
        <PatientApp />
        <ProfessionalApp />
        <Platform />
        <Identification />
        <Centralization />
        <Coordination />
        <Assistant />
        <Security />
        <Benefits />
        <Faq />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
