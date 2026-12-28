import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors duration-(--duration-fast) ease-smooth disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-border bg-transparent hover:bg-muted hover:text-foreground hover:border-border-interactive",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-muted hover:text-foreground",
        link:
          "text-primary underline-offset-4 hover:underline",
        warning:
          "text-warning bg-warning/10 border border-warning/30 hover:bg-warning/20",
        hintUsed:
          "border border-warning bg-warning/20 text-warning hover:bg-warning/30",
        hintFree:
          "border border-success/50 bg-transparent hover:border-success hover:bg-muted hover:text-foreground",
        ban:
          "hover:bg-warning/20 hover:text-warning",
        unban:
          "hover:bg-success/20 hover:text-success",
        dangerGhost:
          "text-destructive hover:bg-destructive/20 hover:text-destructive",
        overlay:
          "bg-background/80 text-foreground hover:bg-background",
      },
      size: {
        default: "h-(--control-h) px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs pointer-coarse:h-11",
        lg: "h-12 rounded-md px-8 text-base",
        xl: "h-14 rounded-lg px-10 text-lg",
        icon: "size-(--control-h)",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button }
