import Image from "next/image";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginForm } from "./login-form";

/**
 * Sign-in screen — port of the prototype's `renderLoginPage()`
 * (`reference/inspire-broadband-crm.html`, ~line 1173), including its
 * radial `--signal-tint` → `--paper` backdrop and the real brand mark
 * (extracted from the prototype into `public/logo-mark.png`) in place of
 * the "IB" text placeholder Task 5 used.
 */
export default async function LoginPage(props: PageProps<"/login">) {
  const session = await auth();
  if (session?.user) {
    redirect("/");
  }

  const searchParams = await props.searchParams;
  const callbackUrlParam = searchParams.callbackUrl;
  const callbackUrl = typeof callbackUrlParam === "string" ? callbackUrlParam : "/";

  return (
    <div
      className="flex flex-1 items-center justify-center px-5 py-12"
      style={{
        background:
          "radial-gradient(circle at top left, var(--color-signal-tint), var(--color-paper))",
      }}
    >
      <div className="w-full max-w-[340px] rounded-2xl border border-line bg-card px-8 py-9 text-center shadow-[0_20px_50px_rgba(18,33,59,0.08)]">
        <span className="mx-auto mb-3.5 flex size-13 items-center justify-center overflow-hidden rounded-[14px] bg-ink p-2">
          <Image
            src="/logo-mark.png"
            alt="Inspire Broadband"
            width={52}
            height={52}
            priority
            className="size-full object-contain"
          />
        </span>
        <h1 className="text-lg font-bold text-ink">Inspire Broadband</h1>
        <p className="mb-5 mt-1 text-sm text-muted">Sales CRM-এ প্রবেশ করতে Login করুন</p>

        <LoginForm callbackUrl={callbackUrl} />

        <p className="mt-4 text-xs text-muted">
          Default admin — username: <span className="font-semibold text-ink-soft">admin</span>,
          password: <span className="font-semibold text-ink-soft">admin123</span>
        </p>
      </div>
    </div>
  );
}
