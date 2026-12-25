/** Names and values under a statement. */
export function Facts({ children }: { children: React.ReactNode }) {
  return (
    <ul data-slot="board-facts" className="sp-facts">
      {children}
    </ul>
  );
}

export function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li>
      <span>{label}</span>
      <span>{children}</span>
    </li>
  );
}
