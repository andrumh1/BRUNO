import * as React from "react";
import { cn } from "@/lib/utils";

/* Botones BRUNO: forma de burbuja (pastilla / círculo) con brillo de vidrio.
   - bruno-pill: reflejo y borde de luz en botones de superficie (outline, secondary, ghost al tocar)
   - bruno-bubble: botón de icono redondo con profundidad, igual que el rail de Reels y «Continuar viendo»
   Objetivo táctil mínimo 40 px (44 px en táctil vía CSS). className siempre puede sobrescribir (twMerge). */
const VARIANTS = {
  default: "bg-primary text-primary-foreground hover:bg-primary/90 bruno-pill bruno-pill--solid",
  destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 bruno-pill bruno-pill--solid",
  outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground bruno-pill",
  secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80 bruno-pill",
  ghost: "hover:bg-accent hover:text-accent-foreground",
  link: "text-primary underline-offset-4 hover:underline",
};
const SIZES = {
  default: "h-10 px-4 py-2 rounded-full",
  sm: "h-9 rounded-full px-3",
  lg: "h-11 rounded-full px-8",
  icon: "h-10 w-10 shrink-0 rounded-full bruno-bubble",
};
const BASE = "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50";

/** Clases de botón reutilizables (AlertDialog y otros primitivos shadcn). */
const buttonVariants = ({ variant = "default", size = "default", className } = {}) => cn(BASE, VARIANTS[variant], SIZES[size], className);

const Button = React.forwardRef(({ className, variant = "default", size = "default", ...props }, ref) => (
  <button className={buttonVariants({ variant, size, className })} ref={ref} {...props} />
));

Button.displayName = "Button";

export { Button, buttonVariants };
