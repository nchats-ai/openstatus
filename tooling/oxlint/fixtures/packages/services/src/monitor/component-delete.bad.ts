// A component is deleted only by the function that ends emptied subscriptions.
async function removeWidgetComponent(tx: DB, id: number) {
  await tx.delete(pageComponent).where(eq(pageComponent.id, id)); // expect: no-page-component-delete
}

async function removeWidgetComponentBySchema(tx: DB, id: number) {
  await tx.delete(schema.pageComponent).where(eq(schema.pageComponent.id, id)); // expect: no-page-component-delete
}
