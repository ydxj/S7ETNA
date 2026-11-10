import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VerificationBadge } from '@/components/ui';
import { I18nProvider, useI18n } from '@/lib/i18n';
import { useWedgeScanner } from '@/lib/scanner';

const wrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider>{children}</I18nProvider>;

describe('internationalisation', () => {
  it('defaults to French and switches the document to RTL for Arabic', () => {
    const { result } = renderHook(() => useI18n(), { wrapper });
    expect(result.current.locale).toBe('fr');
    expect(document.documentElement.dir).toBe('ltr');
    act(() => result.current.setLocale('ar'));
    expect(document.documentElement.dir).toBe('rtl');
    expect(result.current.t('nav.identify')).toBe('تعريف مريض');
    act(() => result.current.setLocale('fr'));
  });

  it('labels verification provenance distinctly', () => {
    render(<I18nProvider><VerificationBadge v="PROFESSIONALLY_VERIFIED" /><VerificationBadge v="PATIENT_REPORTED" /></I18nProvider>);
    expect(screen.getByText('Vérifié')).toBeInTheDocument();
    expect(screen.getByText('Déclaré par le patient')).toBeInTheDocument();
  });
});

describe('keyboard-wedge NFC/QR scanner', () => {
  const type = (text: string) => {
    for (const ch of text) fireEvent.keyDown(window, { key: ch });
    fireEvent.keyDown(window, { key: 'Enter' });
  };

  it('emits a credential typed rapidly by a USB reader', () => {
    const onScan = vi.fn();
    renderHook(() => useWedgeScanner(onScan));
    const payload = 's7n:1:' + 'A'.repeat(43);
    type(payload);
    expect(onScan).toHaveBeenCalledWith(payload);
  });

  it('ignores ordinary text that is not an S7ETNA credential', () => {
    const onScan = vi.fn();
    renderHook(() => useWedgeScanner(onScan));
    type('bonjour');
    expect(onScan).not.toHaveBeenCalled();
  });
});
