import { createFileRoute } from "@tanstack/react-router";

import { SocialReturn } from "@/components/auth/social-return";

export const Route = createFileRoute("/social")({ component: SocialReturn });
