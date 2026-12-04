import { ForbiddenException } from "@nestjs/common";
import { Track } from "../generated/prisma/client";
import { choice, number, str } from "../shared/validation";

const gradeRanges: Partial<Record<Track, [number, number]>> = {
  PRIMARY: [1, 5],
  MIDDLE: [6, 9],
  HIGH: [10, 12],
  CONTINUING: [10, 12],
};

export function profileData(body: Record<string, unknown>, adult: boolean) {
  const track = choice(body.track, Object.values(Track), "Chương trình");
  if (track === "PRIMARY" && !adult) {
    throw new ForbiddenException("Hồ sơ tiểu học do phụ huynh thiết lập.");
  }
  const range = gradeRanges[track];
  return {
    track,
    grade: range ? number(body.grade, "Lớp", range[0], range[1], true) : null,
    name: str(body.name, "Tên hồ sơ", 100),
  };
}
