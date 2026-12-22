import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  collapseVariants,
  pageTransitionVariants,
  slideUpVariants,
} from "./presets";

export function UnboxMotionConfig({ children }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function PageTransition({ transitionKey, className = "", children }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={transitionKey}
        variants={pageTransitionVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export function MotionSurface({ className = "", children, ...props }) {
  return (
    <motion.div
      variants={slideUpVariants}
      initial="hidden"
      animate="visible"
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function CollapsibleSection({ isOpen, className = "", children }) {
  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          variants={collapseVariants}
          initial="hidden"
          animate="visible"
          exit="hidden"
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
