import type { BoardIconName } from "./icons";

/** The services of the page by the names its two languages give them. */
const ICONS = new Map<string, BoardIconName>([
  ["painel web", "web"],
  ["web dashboard", "web"],
  ["api", "dns"],
  ["chat web", "forum"],
  ["web chat", "forum"],
  ["whatsapp", "chat_bubble"],
  ["respostas da ia", "smart_toy"],
  ["ai replies", "smart_toy"],
  ["uploads e arquivos", "upload_file"],
  ["uploads and files", "upload_file"],
]);

export function componentIcon(name: string): BoardIconName {
  return ICONS.get(name.trim().toLowerCase()) ?? "circle";
}
