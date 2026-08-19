import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Button } from "@/components/ui/button";
import { ChangePasswordForm } from "./change-password-form";
import { logoutAction } from "./actions";

/** Forced password change — same card treatment as `/login`, which is the only other screen outside the app shell. */
export default async function ChangePasswordPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  return (
    <div
      className="flex flex-1 items-center justify-center px-5 py-12"
      style={{
        background:
          "radial-gradient(circle at top left, var(--color-signal-tint), var(--color-paper))",
      }}
    >
      <div className="w-full max-w-[360px] rounded-2xl border border-line bg-card px-8 py-9 text-center shadow-[0_20px_50px_rgba(18,33,59,0.08)]">
        <h1 className="text-lg font-bold text-ink">Password পরিবর্তন করুন</h1>
        <p className="mb-5 mt-1 text-sm text-muted">
          নিরাপত্তার জন্য প্রথমবার Login করার পর নতুন Password সেট করতে হবে।
        </p>

        <ChangePasswordForm />

        <form action={logoutAction} className="mt-3">
          <Button type="submit" variant="ghost" size="sm">
            Logout
          </Button>
        </form>
      </div>
    </div>
  );
}
