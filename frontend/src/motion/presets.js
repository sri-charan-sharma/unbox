// Centralized UNBOX Motion Language — GPU-friendly, crisp deceleration, zero bounce

export const EASE_OUT = [0.22, 1, 0.36, 1];
export const EASE_IN_OUT = [0.4, 0, 0.2, 1];

export const DURATION = {
  fast: 0.14,
  base: 0.22,
  slow: 0.32,
};

export const SPRING_SNAPPY = {
  type: "spring",
  stiffness: 440,
  damping: 36,
  mass: 0.75,
};

export const SPRING_GENTLE = {
  type: "spring",
  stiffness: 320,
  damping: 30,
  mass: 0.9,
};

export const fadeVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: DURATION.base, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    transition: { duration: DURATION.fast, ease: EASE_IN_OUT },
  },
};

export const slideUpVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.base, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: DURATION.fast, ease: EASE_IN_OUT },
  },
};

export const slideDownVariants = {
  hidden: { opacity: 0, y: -8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.base, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: DURATION.fast, ease: EASE_IN_OUT },
  },
};

export const scaleInVariants = {
  hidden: { opacity: 0, scale: 0.97 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: DURATION.base, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    transition: { duration: DURATION.fast, ease: EASE_IN_OUT },
  },
};

export const pageTransitionVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.base, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: DURATION.fast, ease: EASE_IN_OUT },
  },
};

export const staggerContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.035,
      delayChildren: 0.02,
    },
  },
};

export const staggerItemVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.base, ease: EASE_OUT },
  },
};

export const collapseVariants = {
  hidden: {
    height: 0,
    opacity: 0,
    overflow: "hidden",
    transition: { duration: DURATION.fast, ease: EASE_IN_OUT },
  },
  visible: {
    height: "auto",
    opacity: 1,
    overflow: "hidden",
    transition: { duration: DURATION.base, ease: EASE_OUT },
  },
};

export const modalOverlayVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: DURATION.fast, ease: EASE_OUT } },
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASE_IN_OUT } },
};

export const modalPanelVariants = {
  hidden: { opacity: 0, scale: 0.96, y: 8 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: DURATION.base, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 6,
    transition: { duration: DURATION.fast, ease: EASE_IN_OUT },
  },
};

export const tapSubtle = { scale: 0.985 };
export const hoverLift = { y: -2 };
