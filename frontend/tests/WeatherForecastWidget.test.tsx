import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WeatherForecastWidget } from '../src/components/admin/WeatherForecastWidget';
import type { EarlyWarningCuaca } from '../src/types/contracts';

const mockCuaca: EarlyWarningCuaca = {
  tersedia: true,
  hari_hujan_ringan: 1,
  hari_hujan_lebat: 1,
  estimasi_hari_tertunda: 1,
  harian: [
    {
      tanggal: '2026-12-03',
      kode_cuaca: 2,
      suhu_maks: 32,
      kelembapan: 68,
      presipitasi_mm: 0,
    },
    {
      tanggal: '2026-12-04',
      kode_cuaca: 61,
      suhu_maks: 28,
      kelembapan: 80,
      presipitasi_mm: 8.5,
    },
    {
      tanggal: '2026-12-05',
      kode_cuaca: 95,
      suhu_maks: 25,
      kelembapan: 88,
      presipitasi_mm: 24.2,
    },
  ],
  per_jam: [
    {
      waktu: '2026-12-03T09:00',
      jam: '09:00',
      kode_cuaca: 1,
      suhu: 30,
      kelembapan: 70,
      presipitasi_mm: 0,
    },
    {
      waktu: '2026-12-03T10:00',
      jam: '10:00',
      kode_cuaca: 61,
      suhu: 29,
      kelembapan: 78,
      presipitasi_mm: 6.2,
    },
  ],
};

describe('WeatherForecastWidget Redesign', () => {
  it('displays location in header, Hari Ini on day 1 and day names on remaining days without scrollbar in Per Hari', () => {
    render(<WeatherForecastWidget cuaca={mockCuaca} lokasi="Surabaya" />);

    expect(screen.getByText(/Surabaya/i)).toBeInTheDocument();
    expect(screen.getByText('Hari Ini')).toBeInTheDocument();
    expect(screen.queryByText('Kamis')).not.toBeInTheDocument();
    expect(screen.getByText('Jumat')).toBeInTheDocument();
    expect(screen.getByText('Sabtu')).toBeInTheDocument();
    expect(screen.getByText('32°')).toBeInTheDocument();
    expect(screen.getByText('68')).toBeInTheDocument();
    expect(screen.getByText('8.5')).toBeInTheDocument();
    expect(screen.queryByText(/3 Des/i)).not.toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Per Hari' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Per Jam' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Per Minggu/i })).not.toBeInTheDocument();
    const dailyRightArrow = screen.getByRole('button', { name: 'Geser prakiraan cuaca ke kanan' });
    expect(dailyRightArrow.className).toContain('lg:hidden');

    const card = screen.getByText('Hari Ini').closest('.pointer-events-none');
    expect(card).not.toBeNull();
  });

  it('switches to Per Jam for today and supports left/right arrow slider scrolling', () => {
    render(<WeatherForecastWidget cuaca={mockCuaca} lokasi="Surabaya" />);

    fireEvent.click(screen.getByRole('button', { name: 'Per Jam' }));
    expect(screen.getByText('09:00')).toBeInTheDocument();
    expect(screen.getByText('10:00')).toBeInTheDocument();
    expect(screen.queryByText(/Hari Ini/i)).not.toBeInTheDocument();

    const slider = screen.getByTestId('weather-cards-slider');
    const scrollBySpy = vi.fn();
    Object.defineProperty(slider, 'scrollBy', {
      value: scrollBySpy,
      configurable: true,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Geser prakiraan cuaca ke kanan' }));
    expect(scrollBySpy).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: 'smooth', left: expect.any(Number) })
    );
  });
});
