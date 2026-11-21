import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getPhoto, putPhoto, type PhotoEnv } from "@/lib/photos/store";

type Ctx = { params: Promise<{ slot: string }> };
const env = () => getCloudflareContext().env as unknown as PhotoEnv;

export const GET = async (_req: Request, { params }: Ctx) => getPhoto(env(), (await params).slot);
export const PUT = async (req: Request, { params }: Ctx) => putPhoto(env(), (await params).slot, req);
