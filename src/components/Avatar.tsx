/** Foto profil bila ada, selain itu inisial di atas `className` (warna/ukuran/bentuk dari pemanggil). */
export function Avatar({
  name,
  src,
  className = "",
  initials,
}: {
  name: string;
  src?: string | null;
  className?: string;
  initials?: string;
}) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`Foto ${name}`} className={`${className} object-cover`} />;
  }
  return (
    <span className={`${className} flex items-center justify-center`} aria-hidden>
      {initials ?? name.charAt(0)}
    </span>
  );
}
