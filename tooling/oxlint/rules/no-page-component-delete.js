import { calleeName } from "../lib/ast.js";

/** Where `removePageComponents` lives, the one place that deletes components. */
const COMPONENT_REMOVAL_FILE = "page-component/internal.ts";

/** `pageComponent` or `schema.pageComponent`. */
function isPageComponentTable(node) {
  if (node?.type === "Identifier") return node.name === "pageComponent";
  return (
    node?.type === "MemberExpression" &&
    !node.computed &&
    node.property?.name === "pageComponent"
  );
}

/**
 * A rule of its own because it also covers API routes that write on the
 * database themselves, where the services mutation guards do not apply.
 */
export default {
  meta: {
    type: "problem",
    docs: {
      description: "Page components are deleted by removePageComponents only.",
    },
    messages: {
      componentDelete:
        "Delete page components with `removePageComponents`: a plain delete turns a subscriber who chose only them into one of the whole page.",
    },
  },
  create(context) {
    const file = context.filename.replaceAll("\\", "/");
    if (file.endsWith(COMPONENT_REMOVAL_FILE)) return {};
    return {
      CallExpression(node) {
        if (
          calleeName(node) === "delete" &&
          isPageComponentTable(node.arguments[0])
        ) {
          context.report({ node, messageId: "componentDelete" });
        }
      },
    };
  },
};
