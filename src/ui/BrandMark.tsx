/** The one bubble-t asset, shared by every surface and the extension icon. */
export function BrandMark({ size = "normal" }: { size?: "normal" | "large" | "xl" }) {
  const className = size === "normal" ? "brand-mark" : `brand-mark ${size}`;
  return (
    <img
      className={className}
      src="/icon/logo.png"
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
