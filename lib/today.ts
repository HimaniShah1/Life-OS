import { cookies } from "next/headers";
import { resolveToday } from "@/lib/clientDate";

export async function getToday(): Promise<string> {
  return resolveToday((await cookies()).get("today")?.value);
}
