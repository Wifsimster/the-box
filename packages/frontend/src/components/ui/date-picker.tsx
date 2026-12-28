import { useState } from "react"
import { useTranslation } from "react-i18next"
import { format, type Locale } from "date-fns"
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "./button"
import { Calendar } from "./calendar"
import { Popover, PopoverContent, PopoverTrigger } from "./popover"
import { cn } from "@/lib/utils"

interface DatePickerProps {
  value: Date
  onChange: (date: Date) => void
  minDate?: Date
  maxDate?: Date
  formatStr?: string
  locale?: Locale
  className?: string
  disabled?: boolean
}

export function DatePicker({
  value,
  onChange,
  minDate,
  maxDate,
  formatStr = "PPP",
  locale,
  className,
  disabled = false,
}: DatePickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  const handlePrevDay = () => {
    const prev = new Date(value)
    prev.setDate(prev.getDate() - 1)
    if (!minDate || prev >= minDate) {
      onChange(prev)
    }
  }

  const handleNextDay = () => {
    const next = new Date(value)
    next.setDate(next.getDate() + 1)
    if (!maxDate || next <= maxDate) {
      onChange(next)
    }
  }

  const isPrevDisabled = minDate ? value <= minDate : false
  const isNextDisabled = maxDate ? value >= maxDate : false

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button
        variant="ghost"
        size="icon"
        onClick={handlePrevDay}
        disabled={disabled || isPrevDisabled}
        className="size-11 sm:size-9"
      >
        <ChevronLeft className="size-4" />
        <span className="sr-only">{t("common.previousDay")}</span>
      </Button>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            disabled={disabled}
            className={cn(
              "min-h-11 min-w-0 flex-1 justify-start gap-2 text-left font-normal sm:min-h-10 sm:min-w-[200px] sm:flex-none",
              !value && "text-muted-foreground"
            )}
          >
            <CalendarIcon className="size-4 text-muted-foreground" />
            {value ? format(value, formatStr, { locale }) : <span>{t("common.pickDate")}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="center">
          <Calendar
            mode="single"
            selected={value}
            onSelect={(date) => {
              if (date) {
                onChange(date)
                setOpen(false)
              }
            }}
            disabled={(date) => {
              if (maxDate && date > maxDate) return true
              if (minDate && date < minDate) return true
              return false
            }}
            defaultMonth={value}
            locale={locale}
          />
        </PopoverContent>
      </Popover>

      <Button
        variant="ghost"
        size="icon"
        onClick={handleNextDay}
        disabled={disabled || isNextDisabled}
        className="size-11 sm:size-9"
      >
        <ChevronRight className="size-4" />
        <span className="sr-only">{t("common.nextDay")}</span>
      </Button>
    </div>
  )
}
