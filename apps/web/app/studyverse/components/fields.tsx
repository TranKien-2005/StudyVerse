"use client";

import { DatePicker, TimePicker } from "antd";
import type { GetProps } from "antd";
import dayjs from "dayjs";
import "dayjs/locale/vi";

dayjs.locale("vi");

const dateFormat = "DD/MM/YYYY";
const timeFormat = "HH:mm";

type FieldProps = {
  value?: string | null; onChange?: (value: string | null) => void;
  id?: string; placeholder?: string; allowClear?: boolean; "aria-label"?: string; className?: string;
  /** Ant Design field style; "borderless" lets a field sit inside a custom control group (Lịch học). */
  variant?: GetProps<typeof DatePicker>["variant"];
};

/** Date field that reads and writes ISO dates (YYYY-MM-DD) and shows Vietnamese day/month order. */
export function DateInput({ value, onChange, placeholder = "dd/mm/yyyy", allowClear = true, ...rest }: FieldProps) {
  return <DatePicker {...rest} format={dateFormat} placeholder={placeholder} allowClear={allowClear} style={{ width: "100%" }}
    value={value ? dayjs(value.slice(0, 10)) : null}
    onChange={(date) => onChange?.(date ? date.format("YYYY-MM-DD") : null)} />;
}

/** 24-hour time field that reads and writes HH:mm. */
export function TimeInput({ value, onChange, placeholder = "hh:mm", allowClear = true, ...rest }: FieldProps) {
  return <TimePicker {...rest} format={timeFormat} minuteStep={5} needConfirm={false} placeholder={placeholder} allowClear={allowClear}
    style={{ width: "100%" }} value={value ? dayjs("2000-01-01T" + value) : null}
    onChange={(time) => onChange?.(time ? time.format(timeFormat) : null)} />;
}
