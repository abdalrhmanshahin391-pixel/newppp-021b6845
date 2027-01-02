import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

/**
 * What is not needed every time, one tap away: a sheet from the side, and from the bottom on a phone.
 */
export function SideSheet({
  lang,
  title,
  about,
  foot,
  onClose,
  children,
}: {
  lang: "en" | "ar";
  title: ReactNode;
  about?: ReactNode;
  foot?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="sh-veil" />
        <Dialog.Content
          className="sh sh-sheet"
          dir={lang === "ar" ? "rtl" : "ltr"}
          lang={lang}
          aria-describedby={undefined}
          // The first thing in it is a search field on some sheets: no keyboard jumps up.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.focus();
          }}
        >
          <header>
            <div>
              <Dialog.Title asChild>
                <h2>{title}</h2>
              </Dialog.Title>
              {about}
            </div>
            <Dialog.Close asChild>
              <button type="button" aria-label={lang === "ar" ? "سكّر" : "Close"}>
                <X aria-hidden="true" />
              </button>
            </Dialog.Close>
          </header>
          <div className="sh-sheet-in">{children}</div>
          {foot && <footer>{foot}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
