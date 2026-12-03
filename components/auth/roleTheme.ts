import type { LoginRole } from "@/lib/auth/authTypes";

// Full class names are listed so Tailwind can find them at build time.
export const ROLE_THEME: Record<LoginRole, {
  label: string;
  icon: "clipboard" | "graduation";
  backdrop: string;
  stripe: string;
  badge: string;
  input: string;
  choice: string;
}> = {
  educator: {
    label: "Educator",
    icon: "clipboard",
    backdrop: "bg-gradient-to-b from-sage/30 to-cream",
    stripe: "bg-sage",
    badge: "bg-sage/35",
    input: "focus:border-sage focus:ring-sage/30",
    choice: "hover:border-sage hover:bg-sage/10 focus-visible:outline-sage",
  },
  student: {
    label: "Student",
    icon: "graduation",
    backdrop: "bg-gradient-to-b from-terracotta/25 to-cream",
    stripe: "bg-terracotta",
    badge: "bg-terracotta/25",
    input: "focus:border-terracotta focus:ring-terracotta/30",
    choice: "hover:border-terracotta hover:bg-terracotta/10 focus-visible:outline-terracotta",
  },
};
