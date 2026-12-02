/* the turnstile, the mark of the site, in the colour of its place (card.css) */
export function Ts({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 30 20" aria-hidden="true">
      <path fill="currentColor" d="M0 0h3.4v20H0zM7 6.4h6v7.2H7zM15 6.4h6v7.2h-6zM23 6.4h6v7.2h-6z" />
    </svg>
  );
}
