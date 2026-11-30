import { BadRequestException } from "@nestjs/common";

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid("Dữ liệu không hợp lệ.");
  return value as Record<string, unknown>;
}

export function invalid(message: string): never {
  throw new BadRequestException(message);
}

export function str(value: unknown, label: string, max = 200, min = 1): string {
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) {
    invalid(label + " không hợp lệ.");
  }
  return value.trim();
}

export function optional(value: unknown, label: string, max?: number): string | undefined {
  return value === "" || value == null ? undefined : str(value, label, max);
}

export function id(value: unknown): string {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)) {
    invalid("Mã bản ghi không hợp lệ.");
  }
  return value;
}

export function choice<T extends string>(value: unknown, options: readonly T[], label: string): T {
  if (typeof value !== "string" || !options.includes(value as T)) invalid(label + " không hợp lệ.");
  return value as T;
}

export function number(value: unknown, label: string, min: number, max: number, whole = false): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max ||
      (whole && !Number.isInteger(value))) invalid(label + " không hợp lệ.");
  return value;
}

export function day(value: unknown): string {
  const date = str(value, "Ngày", 10);
  const timestamp = Date.parse(date + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 10) !== date) invalid("Ngày không hợp lệ.");
  return date;
}

export function time(value: unknown): string {
  const result = str(value, "Giờ", 5);
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(result)) invalid("Giờ không hợp lệ.");
  return result;
}

export function daysBetween(start: string, end: string): number {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}
