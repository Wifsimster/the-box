import { useTranslation } from "react-i18next"
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

interface PaginationProps {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  className?: string
}

function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  className,
}: PaginationProps) {
  const { t } = useTranslation()

  const getVisiblePages = () => {
    const pages: (number | "ellipsis")[] = []
    const delta = 1

    pages.push(1)

    const rangeStart = Math.max(2, currentPage - delta)
    const rangeEnd = Math.min(totalPages - 1, currentPage + delta)

    if (rangeStart > 2) {
      pages.push("ellipsis")
    }

    for (let i = rangeStart; i <= rangeEnd; i++) {
      pages.push(i)
    }

    if (rangeEnd < totalPages - 1) {
      pages.push("ellipsis")
    }

    if (totalPages > 1) {
      pages.push(totalPages)
    }

    return pages
  }

  if (totalPages <= 1) {
    return null
  }

  const visiblePages = getVisiblePages()

  return (
    <nav
      aria-label={t("common.pagination")}
      className={cn("mx-auto flex w-full justify-center", className)}
    >
      <ul className="flex flex-row items-center gap-1">
        <li>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label={t("common.previousPage")}
          >
            <ChevronLeft className="size-4" />
          </Button>
        </li>

        {visiblePages.map((page, index) => (
          <li key={`${page}-${index}`}>
            {page === "ellipsis" ? (
              <span className="flex size-10 items-center justify-center">
                <MoreHorizontal className="size-4" />
                <span className="sr-only">{t("common.morePages")}</span>
              </span>
            ) : (
              <Button
                variant={currentPage === page ? "default" : "ghost"}
                size="icon"
                onClick={() => onPageChange(page)}
                aria-label={t("common.goToPage", { page })}
                aria-current={currentPage === page ? "page" : undefined}
              >
                {page}
              </Button>
            )}
          </li>
        ))}

        <li>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            aria-label={t("common.nextPage")}
          >
            <ChevronRight className="size-4" />
          </Button>
        </li>
      </ul>
    </nav>
  )
}

export { Pagination }
