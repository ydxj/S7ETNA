import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AreaChart, GroupedBars } from '@/components/charts';
import { DataTable, Pagination, Segmented } from '@/components/data';
import { I18nProvider } from '@/lib/i18n';

const wrap = (ui: React.ReactElement) => render(<I18nProvider>{ui}</I18nProvider>);

describe('data components', () => {
  it('paginates with an accurate range and disables out-of-range navigation', () => {
    const onPage = vi.fn();
    wrap(<Pagination page={1} pageSize={20} total={45} onPage={onPage} />);
    expect(screen.getByText('1–20 sur 45')).toBeInTheDocument();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    const [prev, next] = screen.getAllByRole('button');
    expect(prev).toBeDisabled();
    fireEvent.click(next!);
    expect(onPage).toHaveBeenCalledWith(2);
  });

  it('renders rows, opens a row on click or Enter, and shows the empty state', () => {
    const onRow = vi.fn();
    const cols = [{ key: 'n', header: 'Nom', cell: (r: { id: string; name: string }) => r.name }];
    const { rerender } = wrap(<DataTable columns={cols} rows={[{ id: '1', name: 'Ahmed BENJELLOUN' }]} rowKey={(r) => r.id} onRowClick={onRow} empty="Aucun patient" />);
    fireEvent.click(screen.getByText('Ahmed BENJELLOUN'));
    fireEvent.keyDown(screen.getByText('Ahmed BENJELLOUN').closest('tr')!, { key: 'Enter' });
    expect(onRow).toHaveBeenCalledTimes(2);
    rerender(<I18nProvider><DataTable columns={cols} rows={[]} rowKey={(r) => r.id} empty="Aucun patient" /></I18nProvider>);
    expect(screen.getByText('Aucun patient')).toBeInTheDocument();
  });

  it('segmented control reports the selected value and counts', () => {
    const onChange = vi.fn();
    wrap(<Segmented value={"all" as "all" | "doc"} onChange={onChange} items={[{ value: 'all', label: 'Tous', count: 21 }, { value: 'doc', label: 'Médecins', count: 7 }]} />);
    expect(screen.getByText('21')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Médecins'));
    expect(onChange).toHaveBeenCalledWith('doc');
  });
});

describe('charts', () => {
  it('draws an accessible area chart from the data it receives', () => {
    const { container } = wrap(<AreaChart ariaLabel="Consultations par jour" data={[{ label: '01', value: 2 }, { label: '02', value: 9 }, { label: '03', value: 4 }]} />);
    expect(screen.getByRole('img', { name: 'Consultations par jour' })).toBeInTheDocument();
    expect(container.querySelectorAll('path').length).toBeGreaterThan(0);
  });

  it('renders one bar per value and series in grouped bars', () => {
    const { container } = wrap(<GroupedBars ariaLabel="Admissions" series={[{ name: 'Admissions', color: '#000' }, { name: 'Sorties', color: '#999' }]} data={[{ label: 'S1', values: [3, 1] }, { label: 'S2', values: [5, 4] }]} />);
    expect(screen.getByRole('img', { name: 'Admissions' })).toBeInTheDocument();
    expect(container.querySelectorAll('rect').length).toBeGreaterThanOrEqual(4);
  });
});
