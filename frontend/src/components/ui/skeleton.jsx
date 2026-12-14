import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}) {
  return (
    <div
      className={cn("bruno-skeleton rounded-xl", className)}
      {...props} />
  );
}

export { Skeleton }
