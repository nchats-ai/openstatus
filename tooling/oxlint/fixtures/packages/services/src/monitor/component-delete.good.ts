async function removeWidgetComponent(tx: DB, ctx: ServiceContext, id: number) {
  await removePageComponents({ tx, ctx, ids: [id] });
}

async function removeWidgetGroup(tx: DB, id: number) {
  await tx.delete(pageComponentGroup).where(eq(pageComponentGroup.id, id));
}
