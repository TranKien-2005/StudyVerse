import { ItemKind } from "../generated/prisma/client";
import { daysBetween } from "../shared/dates";
import { choice, day, invalid, number, optional, str, time } from "../shared/validation";

const timedKinds: ItemKind[] = ["CLASS", "PRACTICE"];

export function itemData(body: Record<string, unknown>) {
  const kind = choice(body.kind, Object.values(ItemKind), "Loại mục");
  const title = str(body.title, "Tiêu đề", 150);
  const details = optional(body.details, "Nội dung", 6000) ?? null;
  const date = body.date ? day(body.date) : null;
  const start = body.start ? time(body.start) : null;
  const end = body.end ? time(body.end) : null;
  const repeatTo = body.repeatTo ? day(body.repeatTo) : null;
  if (timedKinds.includes(kind) && (!date || !start || !end)) invalid("Hãy nhập đầy đủ ngày, giờ bắt đầu và giờ kết thúc.");
  if ((start || end) && (!date || !start || !end || start >= end)) invalid("Giờ kết thúc phải sau giờ bắt đầu trong cùng một ngày.");
  if (repeatTo && (!date || !start || repeatTo < date || daysBetween(date, repeatTo) > 370)) {
    invalid("Lịch tuần phải có ngày kết thúc trong vòng một năm.");
  }
  if (kind === "LINK" && (!details || !/^https?:\/\//i.test(details))) invalid("Đường dẫn phải bắt đầu bằng https:// hoặc http://.");
  const value = body.value == null ? null : number(body.value, "Giá trị", 0, kind === "GRADE" ? 10 : 10000);
  return { kind, title, details, date, start, end, repeatTo, value, done: body.done === true };
}
