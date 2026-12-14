"use client";
import { useFormStatus } from "react-dom";

export function Submit({ children, primary, busy = "Working...", formAction }: { children: React.ReactNode; primary?: boolean; busy?: string; formAction?: (f: FormData) => void | Promise<void> }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={primary ? "primary" : undefined} disabled={pending} formAction={formAction}>{pending ? busy : children}</button>;
}
