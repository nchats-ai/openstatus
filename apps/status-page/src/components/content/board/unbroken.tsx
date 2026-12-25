/**
 * A text that wraps, with "e-mail" never broken after its hyphen. An address
 * is left as it is.
 */
export function unbroken(text: string) {
  // the captured words are the odd parts of the split
  const parts = text.split(/(?<![\w@.-])(e-mails?)(?![\w@-])/gi);
  if (parts.length === 1) return text;
  return parts.map((part, index) =>
    index % 2 ? (
      <span key={index} className="sp-nb">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
