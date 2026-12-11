'use client';

import React from 'react';
import { formatTimeWithAmPm, parseTimeTo24Hour } from '@/src/lib/utils';

const HOURS = Array.from({ length: 12 }, (_, index) => String(index + 1));
const MINUTES = Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0'));
const SELECT_CLASS =
  'h-10 min-w-0 flex-1 rounded-md border border-[#C5B378]/30 bg-[#072421] px-2 text-sm text-white focus:border-[#D8C78E] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

interface Time12HourPickerProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function Time12HourPicker({
  label,
  value,
  onChange,
  disabled = false,
}: Time12HourPickerProps) {
  const formattedValue = formatTimeWithAmPm(parseTimeTo24Hour(value));
  const match = formattedValue.match(/^(\d{1,2}):([0-5]\d)\s*(AM|PM)$/i);
  const selectedHour = match?.[1] || '';
  const selectedMinute = match?.[2] || '';
  const selectedPeriod = match?.[3]?.toUpperCase() || '';

  const updateTime = (hour: string, minute: string, period: string) => {
    if (!hour) {
      onChange('');
      return;
    }

    onChange(parseTimeTo24Hour(`${hour}:${minute} ${period}`));
  };

  return (
    <div role="group" aria-label={label} className="flex min-w-0 items-center gap-2">
      <select
        aria-label={`${label} hour`}
        value={selectedHour}
        disabled={disabled}
        onChange={(event) =>
          updateTime(event.target.value, selectedMinute || '00', selectedPeriod || 'AM')
        }
        className={SELECT_CLASS}
      >
        <option value="">Hour</option>
        {HOURS.map((hour) => (
          <option key={hour} value={hour}>{hour}</option>
        ))}
      </select>
      <span aria-hidden="true" className="text-sm text-[#D8C78E]">:</span>
      <select
        aria-label={`${label} minute`}
        value={selectedMinute}
        disabled={disabled || !selectedHour}
        onChange={(event) =>
          updateTime(selectedHour, event.target.value, selectedPeriod || 'AM')
        }
        className={SELECT_CLASS}
      >
        <option value="" disabled>Min</option>
        {MINUTES.map((minute) => (
          <option key={minute} value={minute}>{minute}</option>
        ))}
      </select>
      <select
        aria-label={`${label} AM or PM`}
        value={selectedPeriod}
        disabled={disabled || !selectedHour}
        onChange={(event) =>
          updateTime(selectedHour, selectedMinute || '00', event.target.value)
        }
        className={SELECT_CLASS}
      >
        <option value="" disabled>AM/PM</option>
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}
