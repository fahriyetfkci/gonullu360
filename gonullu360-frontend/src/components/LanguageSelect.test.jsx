import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LanguageSelect from './LanguageSelect';

const languages = ['Almanca', 'Fransızca', 'İngilizce'];

describe('LanguageSelect', () => {
  it('odaklandığında dropdown açar, arama yapar ve seçim yapınca kapanır', () => {
    const onSelect = vi.fn();
    render(<LanguageSelect languages={languages} value="" onSelect={onSelect} />);

    const input = screen.getByPlaceholderText('Dil ara...');
    fireEvent.focus(input);

    expect(screen.getByText('Almanca')).toBeInTheDocument();
    expect(screen.getByText('Fransızca')).toBeInTheDocument();
    expect(screen.getByText('İngilizce')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'alm' } });
    expect(screen.getByText('Almanca')).toBeInTheDocument();
    expect(screen.queryByText('Fransızca')).not.toBeInTheDocument();

    fireEvent.mouseDown(screen.getByText('Almanca'));
    expect(onSelect).toHaveBeenCalledWith('Almanca');
    expect(screen.queryByText('Almanca')).not.toBeInTheDocument();
  });

  it('eşleşen dil yoksa boş durum mesajını gösterir', () => {
    render(<LanguageSelect languages={languages} value="" onSelect={vi.fn()} />);

    const input = screen.getByPlaceholderText('Dil ara...');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Korece' } });

    expect(screen.getByText('Dil bulunamadı.')).toBeInTheDocument();
    expect(screen.queryByText('Almanca')).not.toBeInTheDocument();
  });

  it('kontrollü arama modunda üst bileşenin arama değerini kullanır', () => {
    const onSearchChange = vi.fn();
    render(
      <LanguageSelect
        languages={languages}
        value=""
        onSelect={vi.fn()}
        search="fran"
        onSearchChange={onSearchChange}
      />
    );

    const input = screen.getByPlaceholderText('Dil ara...');
    fireEvent.focus(input);
    expect(screen.getByText('Fransızca')).toBeInTheDocument();
    expect(screen.queryByText('Almanca')).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'ing' } });
    expect(onSearchChange).toHaveBeenCalledWith('ing');
  });

  it('input, dropdown, seçenek ve hover renklerini tema değişkenleriyle kullanır', () => {
    render(<LanguageSelect languages={languages} value="" onSelect={vi.fn()} />);

    const input = screen.getByPlaceholderText('Dil ara...');
    expect(input.style.background).toBe('var(--g360-surface)');
    expect(input.style.color).toBe('var(--g360-text)');
    expect(input.style.border).toContain('var(--g360-border-input)');

    fireEvent.focus(input);
    const option = screen.getByText('Almanca');
    expect(option.style.background).toBe('var(--g360-surface)');
    expect(option.style.color).toBe('var(--g360-text)');
    expect(option.parentElement.style.background).toBe('var(--g360-surface)');
    expect(option.parentElement.style.border).toContain('var(--g360-language-border)');

    fireEvent.mouseEnter(option);
    expect(option.style.background).toBe('var(--g360-menu-hover)');
    fireEvent.mouseLeave(option);
    expect(option.style.background).toBe('var(--g360-surface)');
  });

  it('boş durum metni tema değişkeniyle gelir', () => {
    render(<LanguageSelect languages={languages} value="" onSelect={vi.fn()} />);
    const input = screen.getByPlaceholderText('Dil ara...');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'yok' } });
    expect(screen.getByText('Dil bulunamadı.').style.color).toBe('var(--g360-text-label-2)');
  });
});
