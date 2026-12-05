export default function Logo({
  size = 44,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <img
      src="/icon.svg"
      alt="DD Investment"
      style={{ width: size, height: size, borderRadius: size * 0.24 }}
      className={`shadow-md shadow-primary/30 ${className}`}
    />
  );
}
