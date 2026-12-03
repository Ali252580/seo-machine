export function isVerifiedPlatformAdmin(
  identity: { userEmail: string; emailVerified: boolean },
  ...configured: (string | undefined)[]
) {
  if (!identity.emailVerified) return false;

  const email = identity.userEmail.trim().toLowerCase();
  return (
    Boolean(email) &&
    configured.some((list) =>
      list?.split(",").some((value) => value.trim().toLowerCase() === email),
    )
  );
}
