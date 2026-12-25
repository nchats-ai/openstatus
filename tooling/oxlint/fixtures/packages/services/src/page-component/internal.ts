// The one file that may delete components.
async function removeWidgetComponents(tx: DB, ids: number[]) {
  await tx.delete(pageComponent).where(inArray(pageComponent.id, ids));
}
