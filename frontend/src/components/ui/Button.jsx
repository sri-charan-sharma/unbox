import { motion } from "motion/react";
import { tapSubtle } from "../../motion/presets";

export function Button({
  variant = "secondary",
  size = "md",
  type = "button",
  className = "",
  disabled = false,
  children,
  ...props
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileTap={disabled ? undefined : tapSubtle}
      className={`ui-btn ui-btn-${variant} ui-btn-${size} ${className}`.trim()}
      {...props}
    >
      {children}
    </motion.button>
  );
}
