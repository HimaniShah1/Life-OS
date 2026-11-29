import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Workers AI only exists remotely, and the remote proxy cannot pass Cloudflare Access. Locally the AI binding is absent and
// planning falls back to the template plan. Test the AI planner on the deployed site.
initOpenNextCloudflareForDev({ remoteBindings: false });

const config: NextConfig = { turbopack: { root: import.meta.dirname } };

export default config;
