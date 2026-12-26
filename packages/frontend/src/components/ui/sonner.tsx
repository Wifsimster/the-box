import type { CSSProperties } from "react"
import { useTranslation } from "react-i18next"
import { Toaster as SonnerToaster, type ToasterProps } from "sonner"

const toasterStyle = {
  "--normal-bg": "var(--card)",
  "--normal-text": "var(--card-foreground)",
  "--normal-border": "var(--border)",
  "--border-radius": "var(--radius)",
} as CSSProperties

export function Toaster({ style, ...props }: ToasterProps) {
  const { t } = useTranslation()
  return (
    <SonnerToaster
      theme="dark"
      position="top-right"
      closeButton
      containerAriaLabel={t("common.notificationsRegion")}
      style={{ ...toasterStyle, ...style }}
      mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 4rem)', left: '0.75rem', right: '0.75rem' }}
      toastOptions={{
        closeButtonAriaLabel: t("common.closeNotification"),
        classNames: {
          toast: "font-sans shadow-overlay!",
          description: "text-muted-foreground!",
          actionButton: "bg-primary! text-primary-foreground!",
          cancelButton: "bg-muted! text-muted-foreground!",
          success: "border-success/50! [&_[data-icon]]:text-success",
          error: "border-error/50! [&_[data-icon]]:text-error",
          warning: "border-warning/50! [&_[data-icon]]:text-warning",
          info: "border-neon-blue/50! [&_[data-icon]]:text-neon-blue",
        },
      }}
      {...props}
    />
  )
}
