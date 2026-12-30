'use client';
import { Label, ListBox, Select } from '@/components/ui/heroui-select';

export default function HeroUISelectDemo() {
  return (
    <div className="flex min-h-[320px] w-full items-center justify-center p-8">
      <Select className="w-[256px]" placeholder="Select one">
        <Label>State</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {[
              ['florida', 'Florida'],
              ['delaware', 'Delaware'],
              ['california', 'California'],
              ['texas', 'Texas'],
              ['new-york', 'New York'],
              ['washington', 'Washington'],
            ].map(([id, label]) => (
              <ListBox.Item key={id} id={id} textValue={label}>
                <Label>{label}</Label>
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
    </div>
  );
}
