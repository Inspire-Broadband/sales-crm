import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage(props: PageProps<"/login">) {
  const session = await auth();
  if (session?.user) {
    redirect("/");
  }

  const searchParams = await props.searchParams;
  const callbackUrlParam = searchParams.callbackUrl;
  const callbackUrl = typeof callbackUrlParam === "string" ? callbackUrlParam : "/";

  return (
    <div className="flex flex-1 items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-signal text-lg font-bold text-white">
            IB
          </div>
          <div>
            <h1 className="text-xl font-semibold text-ink">Inspire Broadband</h1>
            <p className="mt-1 text-sm text-ink-soft">Sales CRM-এ প্রবেশ করতে Login করুন</p>
          </div>
        </div>

        <LoginForm callbackUrl={callbackUrl} />

        <p className="mt-6 text-center text-xs text-muted">
          Default admin — username: <span className="font-semibold text-ink-soft">admin</span>,
          password: <span className="font-semibold text-ink-soft">admin123</span>
        </p>
      </div>
    </div>
  );
}
