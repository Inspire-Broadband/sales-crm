import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ChangePasswordForm } from "./change-password-form";
import { logoutAction } from "./actions";

export default async function ChangePasswordPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-8 shadow-sm">
        <div className="mb-6 text-center">
          <h1 className="text-xl font-semibold text-ink">Password পরিবর্তন করুন</h1>
          <p className="mt-1 text-sm text-ink-soft">
            নিরাপত্তার জন্য প্রথমবার Login করার পর নতুন Password সেট করতে হবে।
          </p>
        </div>

        <ChangePasswordForm />

        <form action={logoutAction} className="mt-4 text-center">
          <button type="submit" className="text-xs text-muted underline hover:text-ink-soft">
            Logout
          </button>
        </form>
      </div>
    </div>
  );
}
