import { redirect } from "next/navigation";
import { auth, getAuthProviderStatus } from "@/auth";
import { SignInPanel } from "@/components/SignInPanel";

export const dynamic = "force-dynamic";

export default async function SignInPage(props: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const session = await auth();
  const searchParams = await props.searchParams;
  const callbackUrl = searchParams.callbackUrl || "/";

  if (session?.user) {
    redirect(callbackUrl);
  }

  const providers = getAuthProviderStatus();

  return (
    <div className="py-8">
      <SignInPanel providers={providers} callbackUrl={callbackUrl} />
    </div>
  );
}
