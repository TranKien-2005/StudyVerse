import { cookies } from "next/headers";
import { StudyVerse } from "./studyverse/workspace";

export default async function Home() {
  const hasSessionCookie = (await cookies()).has("studyverse");
  return <StudyVerse hasSessionCookie={hasSessionCookie} />;
}
