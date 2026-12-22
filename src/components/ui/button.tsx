import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import * as React from "react";
export const buttonVariants = cva(
  "primary inline-flex items-center justify-center gap-2 rounded-full",
);
export function Button({
  asChild,
  className,
  ...props
}: React.ComponentProps<"button"> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return <Component className={buttonVariants({ className })} {...props} />;
}
