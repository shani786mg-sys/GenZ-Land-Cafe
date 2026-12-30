const base =
  "inline-flex items-center justify-center gap-2 rounded-sm font-semibold transition-[background-color,border-color,color,scale] duration-150 enabled:active:scale-[0.97] [a]:active:scale-[0.97] disabled:cursor-not-allowed select-none text-center";

const variants = {
  primary:
    "bg-primary text-background hover:bg-hover disabled:bg-border disabled:text-muted disabled:hover:bg-border",
  outline: "border border-control text-foreground hover:border-foreground hover:bg-foreground/5",
  danger: "bg-danger text-background hover:bg-danger/85 disabled:bg-border disabled:text-muted",
  dangerOutline: "border border-control text-danger hover:border-danger hover:bg-danger/10 disabled:text-muted",
  dangerQuiet: "text-danger hover:underline",
  quiet: "text-foreground hover:text-primary",
};

const sizes = {
  sm: "min-h-11 px-4 text-sm",
  md: "min-h-12 px-5 text-base",
  lg: "min-h-14 px-7 text-lg",
};

export function button(
  variant: keyof typeof variants = "primary",
  size: keyof typeof sizes = "md",
  extra = "",
): string {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

export const iconButton =
  "relative inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-foreground transition-[color,scale] duration-150 active:scale-90 hover:text-primary";
