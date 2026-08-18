"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { auth, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";

export interface ChangePasswordFormState {
  error: string | null;
}

/** Matches prisma/seed.ts's BCRYPT_SALT_ROUNDS. */
const BCRYPT_SALT_ROUNDS = 10;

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

  const newPasswordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: newPasswordHash, mustChangePassword: false },
  });

  redirect("/");
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
