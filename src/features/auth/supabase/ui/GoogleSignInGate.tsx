import { GoogleFill } from "@mingcute/react";
import { useTranslation } from "@/languages";
import Button from "@/shared/ui/Button";
import { useAccountStore } from "../store/accountStore";

const COPY = {
  en: {
    title: "Sign in to Spotifit",
    hint: "Spotifit needs your Google account. Your favorites, settings and playlists follow you.",
    continue: "Continue with Google",
    waiting: "Finish the sign-in in your browser, then come back to Spotifit.",
    retry: "Try again",
    failed: "Sign-in failed",
  },
  fr: {
    title: "Connexion à Spotifit",
    hint: "Spotifit a besoin de ton compte Google. Tes favoris, tes réglages et tes playlists te suivent.",
    continue: "Continuer avec Google",
    waiting:
      "Termine la connexion dans ton navigateur, puis reviens à Spotifit.",
    retry: "Réessayer",
    failed: "La connexion a échoué",
  },
};

/**
 * The whole app waits here until a Supabase session exists.
 * There is no way past it: no tab, no player, no "later" button.
 */
export function GoogleSignInGate() {
  const { locale } = useTranslation();
  const copy = locale.startsWith("fr") ? COPY.fr : COPY.en;
  const status = useAccountStore((state) => state.status);
  const error = useAccountStore((state) => state.error);
  const signIn = useAccountStore((state) => state.signIn);
  const clearError = useAccountStore((state) => state.clearError);
  const opening = status === "opening";

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-bg-canvas px-[24px] py-[28px]">
      <div className="flex w-full max-w-[360px] flex-col items-center gap-[12px] text-center">
        <h1 className="m-0 text-[24px] font-[650] leading-[1.15] tracking-[-0.03em] text-text-primary">
          {copy.title}
        </h1>
        <p className="m-0 text-[13px] leading-[1.45] text-text-tertiary">
          {opening ? copy.waiting : copy.hint}
        </p>
        <Button
          variant="secondary"
          className="mt-[6px] w-full gap-[8px]"
          disabled={opening}
          onClick={() => void signIn()}
        >
          {opening ? (
            <span className="size-[14px] animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <GoogleFill size={16} />
          )}
          <span>{copy.continue}</span>
        </Button>
        {error ? (
          <div className="mt-[2px] flex w-full flex-col items-center gap-[8px]">
            <span className="text-[12px] font-[600] text-red-500">
              {copy.failed}
            </span>
            <code className="max-w-full overflow-x-auto rounded-[8px] bg-fill px-[8px] py-[6px] text-left text-[12px] break-words whitespace-pre-wrap text-text-secondary select-all">
              {error}
            </code>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                clearError();
                void signIn();
              }}
            >
              {copy.retry}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
