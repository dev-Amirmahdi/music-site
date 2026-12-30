'use client';

import { I18nProvider } from '@heroui/react';
import { usePathname } from 'next/navigation';
import { Label, ListBox, Select } from './heroui-select';

export type SelectOption = { value: string | number; label: string; disabled?: boolean };
type SiteSelectProps = {
  value: string | number;
  onValueChange: (value: string) => void;
  options: readonly SelectOption[];
  'aria-label': string;
  id?: string;
  name?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
};

// Keep empty "all" values distinct from the unselected state in React Aria.
const optionKey = (value: string | number) => `option:${String(value)}`;

export function SiteSelect({
  value,
  options,
  onValueChange,
  className = '',
  disabled,
  required,
  ...props
}: SiteSelectProps) {
  const profile = usePathname().startsWith('/profile');
  const themeClass = profile ? ' site-select--profile' : '';
  return (
    <I18nProvider locale="fa-IR">
      <Select
        {...props}
        className={`site-select${themeClass} ${className}`}
        value={optionKey(value)}
        isDisabled={disabled}
        isRequired={required}
        disabledKeys={options
          .filter((option) => option.disabled)
          .map((option) => optionKey(option.value))}
        onChange={(key) => {
          const option = options.find((entry) => optionKey(entry.value) === key);
          if (option) onValueChange(String(option.value));
        }}
      >
        <Select.Trigger className="site-select__trigger">
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover className={`site-select__popover${themeClass}`} placement="bottom start">
          <ListBox className="site-select__list">
            {options.map((option) => (
              <ListBox.Item
                key={optionKey(option.value)}
                id={optionKey(option.value)}
                textValue={option.label}
                className="site-select__option"
              >
                <Label>{option.label}</Label>
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
    </I18nProvider>
  );
}
