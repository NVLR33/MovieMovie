/* eslint-disable @next/next/no-img-element */
export default function Avatar({
  name,
  src,
  size = 36,
  frame = 'none',
}: {
  name: string;
  src?: string | null;
  size?: number;
  frame?: string | null;
}) {
  return (
    <span
      className={`avatar avatar-${frame || 'none'}`}
      style={{ width: size, height: size, fontSize: size * 0.28 }}
    >
      {src ? <img src={src} alt={name} /> : name.slice(0, 2).toUpperCase()}
    </span>
  );
}
