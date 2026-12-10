import { Suspense } from "react";
import { SignInForm } from "@/components/auth/sign-in-form";
import { LoadingState } from "@/components/shared/loading-state";
import { hasOwnerProfile } from "@/lib/auth/owner";

async function SignInContent() {
  const ownerExists = await hasOwnerProfile();
  return <SignInForm hasOwner={ownerExists} />;
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4">
          <LoadingState variant="briefing" />
        </div>
      }
    >
      <SignInContent />
    </Suspense>
  );
}
