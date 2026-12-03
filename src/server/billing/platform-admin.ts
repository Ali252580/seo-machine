export function isVerifiedPlatformAdmin(
  identity: { userEmail: string; emailVerified: boolean },
  configured: string | undefined,
  designatedAdmin?: string,
) {
  if (!identity.emailVerified) return false;

  const email = identity.userEmail.trim().toLowerCase();
  if (!email) return false;

  const designatedEmail = designatedAdmin?.trim().toLowerCase();
  if (designatedEmail)
    return !designatedEmail.includes(",") && email === designatedEmail;

  return (
    configured
      ?.split(",")
      .some((value) => value.trim().toLowerCase() === email) ?? false
  );
}
