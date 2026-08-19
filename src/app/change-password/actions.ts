"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { auth, signOut } from "@/auth";
import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/prisma";
import { passwordSchema } from "@/lib/validation/user";

export interface ChangePasswordFormState {
  error: string | null;
}

export async function changePasswordAction(
  _prevState: ChangePasswordFormState,
  formData: FormData,
): Promise<ChangePasswordFormState> {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const currentPassword = formData.get("currentPassword");
  const newPassword = formData.get("newPassword");
  const confirmPassword = formData.get("confirmPassword");

  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string" ||
    typeof confirmPassword !== "string" ||
    currentPassword.length === 0 ||
    newPassword.length === 0 ||
    confirmPassword.length === 0
  ) {
    return { error: "সব ঘর পূরণ করুন।" };
  }

  if (newPassword !== confirmPassword) {
    return { error: "নতুন Password দুটি মিলছে না।" };
  }

  // Same length rule the Admin Users form enforces (`@/lib/validation/user.ts`'s
  // `passwordSchema`) — before this fix, this was the one path that only
  // checked "non-empty", so a freshly seeded admin's very first post-login
  // action could set their password to a single character.
  const passwordCheck = passwordSchema.safeParse(newPassword);
  if (!passwordCheck.success) {
    return { error: passwordCheck.error.issues[0]?.message ?? "Password সঠিক নয়।" };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.userId },
  });
  if (!user) {
    redirect("/login");
  }

  const currentPasswordMatches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!currentPasswordMatches) {
    return { error: "বর্তমান Password সঠিক নয়।" };
  }

  const newPasswordSameAsCurrent = await bcrypt.compare(newPassword, user.passwordHash);
  if (newPasswordSameAsCurrent) {
    return {
      error: "নতুন Password অবশ্যই বর্তমান Password থেকে ভিন্ন হতে হবে।",
    };
  }

  const newPasswordHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: newPasswordHash, mustChangePassword: false },
  });

  redirect("/");
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
