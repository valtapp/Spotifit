import { GoogleFill } from "@mingcute/react";
import { useTranslation } from "@/languages";
import Button from "@/shared/ui/Button";
import { useAccountStore } from "../store/accountStore";

const COPY = {
  en: {
    hint: "Sign in to attach your favorites, settings and playlists to your account.",
    continue: "Continue with Google",
    waiting: "Finish the sign-in in your browser, then come back to Spotifit.",
    signOut: "Sign out",
    failed: "Sign-in failed. Try again.",
    callback: "The browser did not return to Spotifit. Try again.",
  },
  fr: {
    hint: "Connectez-vous pour rattacher vos favoris, vos réglages et vos playlists à votre compte.",
    continue: "Continuer avec Google",
    waiting:
      "Terminez la connexion dans votre navigateur, puis revenez à Spotifit.",
    signOut: "Se déconnecter",
    failed: "La connexion a échoué. Réessayez.",
    callback: "Le navigateur n'est pas revenu à Spotifit. Réessayez.",
  },
};

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    return (
      <img
        src={url}
        alt=""
        className="size-[38px] shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-border-alpha-14 text-[15px] font-[600] text-text-primary">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function GoogleAccountCard() {
  const { locale } = useTranslation();
  const copy = locale.startsWith("fr") ? COPY.fr : COPY.en;
  const status = useAccountStore((state) => state.status);
  const user = useAccountStore((state) => state.user);
  const error = useAccountStore((state) => state.error);
  const signIn = useAccountStore((state) => state.signIn);
  const signOut = useAccountStore((state) => state.signOut);

  return (
    <div className="flex flex-col gap-[10px] rounded-[16px] border border-border-primary p-[14px]">
      {user ? (
        <div className="flex items-center gap-[12px]">
          <Avatar name={user.name} url={user.avatarUrl} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body font-[500] text-text-primary">
              {user.name}
            </span>
            <span className="truncate text-caption text-text-secondary">
              {user.email}
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void signOut()}>
            {copy.signOut}
          </Button>
        </div>
      ) : (
        <>
          <span className="text-caption text-text-secondary">
            {status === "opening" ? copy.waiting : copy.hint}
          </span>
          <Button
            variant="secondary"
            className="w-full gap-[8px]"
            disabled={status === "opening"}
            onClick={() => void signIn()}
          >
            {status === "opening" ? (
              <span className="size-[14px] animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <GoogleFill size={16} />
            )}
            <span>{copy.continue}</span>
          </Button>
        </>
      )}
      {error ? (
        <span className="text-caption text-red-500">
          {error === "google_callback_failed" ? copy.callback : copy.failed}
        </span>
      ) : null}
    </div>
  );
}
