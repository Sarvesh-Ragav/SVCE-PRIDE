import { motion } from "framer-motion";

export default function PageLoader({ label = "Loading" }) {
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <motion.div
        className="page-loader-mark"
        animate={{ rotate: 360 }}
        transition={{ duration: 1.1, ease: "linear", repeat: Infinity }}
      />
      <p>{label}</p>
    </div>
  );
}
